/**
 * Runtime 2B — ingestão de JudicialEvent contra PostgreSQL REAL (ver
 * test-support.ts): dedupe, seleção de destino (filhas → raiz), revisão
 * (ambíguo, suspenso, não aceito) e aplicação na mesma transação.
 */
import type { WorkflowDefinition } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import type { WorkflowSignalInput } from "../engine/signals";
import { dispatchWorkflow } from "./dispatch";
import {
  JUDICIAL_EVENT_STATUS,
  MAX_SIGNAL_EVENT_DATA_BYTES,
  ingestJudicialEvent,
  type IngestJudicialEventInput,
} from "./judicial-events";
import { readTransitionMetadata } from "./metadata";
import { startWorkflowInstance } from "./start";
import {
  DB_TEST_OPTIONS,
  NOW,
  at,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  exameJson,
  fakeHandlers,
  inRollback,
  isLocalDb,
  newRequestKey,
  periciasJson,
  rootJson,
  signals,
} from "./test-support";
import type { Tx } from "./types";

const RAW_TEXT = "Texto integral da intimação (fica só no JudicialEvent).";

describe.skipIf(!isLocalDb)(
  "runtime — JudicialEvent (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    async function seed(tx: Tx) {
      const root = await createDefinition(tx, {
        key: "je-root",
        version: 1,
        json: rootJson("je-exame"),
      });
      await createDefinition(tx, {
        key: "je-exame",
        version: 1,
        json: exameJson(),
      });
      const pericias = await createDefinition(tx, {
        key: "je-pericias",
        version: 1,
        json: periciasJson("je-exame"),
      });
      return { root, pericias };
    }

    /** Caso raiz ligado a um processo, com um helper de envio de sinais. */
    async function caseOn(tx: Tx, definition: WorkflowDefinition) {
      const parties = await createCaseParties(tx);
      const fakes = fakeHandlers();
      const started = await startWorkflowInstance(
        tx,
        {
          requestKey: newRequestKey(),
          definitionId: definition.id,
          clientId: parties.client.id,
          processId: parties.process.id,
          startedVia: "ATTENDANCE",
        },
        { now: NOW, handlers: fakes.registry },
      );
      const id = started.instance.id;
      const current = () =>
        tx.workflowInstance.findUniqueOrThrow({ where: { id } });
      const send = async (
        build: (i: typeof started.instance) => WorkflowSignalInput,
      ) =>
        dispatchWorkflow(
          tx,
          { instanceId: id, signal: build(await current()) },
          { now: NOW, handlers: fakes.registry },
        );
      const ingest = (
        type: string,
        dedupeKey: string,
        extra: Partial<IngestJudicialEventInput> = {},
      ) =>
        ingestJudicialEvent(
          tx,
          {
            processId: parties.process.id,
            type,
            source: "API",
            provider: "DJEN",
            externalId: dedupeKey,
            dedupeKey: `djen:${dedupeKey}`,
            occurredAt: at(-60),
            payload: { resumo: "Conteúdo normalizado" },
            rawText: RAW_TEXT,
            ...extra,
          },
          { now: at(5), handlers: fakes.registry },
        );
      const history = (instanceId = id) =>
        tx.workflowTransition.count({ where: { instanceId } });
      const children = () =>
        tx.workflowInstance.findMany({
          where: { parentInstanceId: id },
          orderBy: { id: "asc" },
        });
      return { parties, fakes, id, current, send, ingest, history, children };
    }
    type Case = Awaited<ReturnType<typeof caseOn>>;

    /** COLETAR → AVALIAR → SIM → AGUARDAR (WAIT). */
    async function toAguardar(c: Case) {
      await c.send((i) => signals.taskDone(i));
      await c.send((i) => signals.answer(i, "SIM"));
    }
    /** … → EXAME (SUBFLOW) com um filho esperando LAUDO_JUNTADO. */
    async function toExame(c: Case) {
      await toAguardar(c);
      await c.send(() => signals.domain("EXAME_SOLICITADO", 1));
      const [child] = await c.children();
      return child;
    }
    const inTest = (fn: (tx: Tx) => Promise<void>) => inRollback(prisma, fn);

    it("29. evento sem workflow no processo ⇒ fica RECEIVED (nenhum caso é criado)", async () => {
      await inTest(async (tx) => {
        const { process } = await createCaseParties(tx);
        const result = await ingestJudicialEvent(
          tx,
          {
            processId: process.id,
            type: "INTIMACAO",
            source: "MANUAL",
            dedupeKey: "manual:req-1",
            occurredAt: at(-10),
          },
          { now: NOW },
        );
        expect(result).toMatchObject({
          duplicate: false,
          outcome: "RECEIVED",
          dispatch: null,
          evaluations: [],
          event: {
            status: JUDICIAL_EVENT_STATUS.RECEIVED,
            appliedInstanceId: null,
          },
        });
        expect(
          await tx.workflowInstance.count({ where: { processId: process.id } }),
        ).toBe(0);
      });
    });

    it("30/31. duplicado: uma linha só, nada reaplicado, e o original continua APPLIED", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await toAguardar(c);

        const first = await c.ingest("DECISAO_FINAL", "evt-1");
        expect(first.outcome).toBe("APPLIED");
        const historyAfterFirst = await c.history();
        const stateAfterFirst = await c.current();

        const again = await c.ingest("DECISAO_FINAL", "evt-1", {
          payload: { resumo: "reenvio com outro conteúdo" },
        });
        expect(again).toMatchObject({
          duplicate: true,
          outcome: "DUPLICATE",
          dispatch: null,
          event: {
            id: first.event.id,
            status: JUDICIAL_EVENT_STATUS.APPLIED,
            appliedInstanceId: c.id,
            payload: { resumo: "Conteúdo normalizado" },
          },
        });
        expect(
          await tx.judicialEvent.count({
            where: { processId: c.parties.process.id },
          }),
        ).toBe(1);
        expect(await c.history()).toBe(historyAfterFirst);
        expect(await c.current()).toEqual(stateAfterFirst);
      });
    });

    it("32. exatamente uma filha aceita ⇒ aplica na filha; a raiz só anda pelo SUBFLOW_ENDED automático", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        const child = await toExame(c);
        const rootBefore = await c.current();

        const result = await c.ingest("LAUDO_JUNTADO", "laudo-1");
        expect(result).toMatchObject({
          outcome: "APPLIED",
          event: { appliedInstanceId: child.id },
        });
        expect(
          await tx.workflowInstance.findUniqueOrThrow({
            where: { id: child.id },
          }),
        ).toMatchObject({
          status: "CLOSED",
          currentNodeKey: "CONCLUIDO",
          closeReason: "CONCLUIDO",
        });
        // O evento é da filha; a raiz não o recebe — recebe a conclusão.
        expect(
          await tx.workflowTransition.count({
            where: { instanceId: c.id, judicialEventId: result.event.id },
          }),
        ).toBe(0);
        expect(result.dispatch).toMatchObject({
          status: "APPLIED",
          subflowEnds: [
            {
              childInstanceId: child.id,
              parentInstanceId: c.id,
              outcome: "CONCLUIDO",
              status: "APPLIED",
            },
          ],
        });
        expect(await c.current()).toMatchObject({
          currentNodeKey: "AGUARDAR",
          lockVersion: rootBefore.lockVersion + 1,
        });
      });
    });

    it("33. duas filhas aceitam ⇒ NEEDS_REVIEW (ambíguo), nenhuma é movida", async () => {
      await inTest(async (tx) => {
        const { pericias } = await seed(tx);
        const c = await caseOn(tx, pericias);
        await c.send((i) => signals.taskDone(i));
        const children = await c.children();
        expect(children).toHaveLength(2);

        const result = await c.ingest("LAUDO_JUNTADO", "laudo-2");
        expect(result).toMatchObject({
          outcome: "NEEDS_REVIEW",
          dispatch: null,
          event: {
            status: JUDICIAL_EVENT_STATUS.NEEDS_REVIEW,
            appliedInstanceId: null,
            reviewNote: `AMBIGUOUS: subfluxos #${children[0].id}, #${children[1].id} aceitam LAUDO_JUNTADO.`,
          },
        });
        for (const child of children) {
          expect(await c.history(child.id)).toBe(1); // só o START
        }
      });
    });

    it("34. nenhuma filha aceita e a raiz aceita ⇒ aplica na raiz (e o filho aguardado é cancelado)", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        const child = await toExame(c);

        const result = await c.ingest("ACORDO_HOMOLOGADO", "acordo-1");
        expect(result).toMatchObject({
          outcome: "APPLIED",
          event: { appliedInstanceId: c.id },
        });
        expect(result.evaluations).toEqual([
          expect.objectContaining({
            instanceId: child.id,
            role: "CHILD",
            evaluation: expect.objectContaining({ accepted: false }),
          }),
          expect.objectContaining({
            instanceId: c.id,
            role: "ROOT",
            evaluation: expect.objectContaining({ accepted: true }),
          }),
        ]);
        expect(await c.current()).toMatchObject({
          status: "CLOSED",
          currentNodeKey: "ENCERRADO",
        });
        expect(
          (
            await tx.workflowInstance.findUniqueOrThrow({
              where: { id: child.id },
            })
          ).status,
        ).toBe("CANCELED");
      });
    });

    it("35/39. ninguém aceita (tipo válido que não se aplica) ⇒ NEEDS_REVIEW, sem erro 500", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await toAguardar(c);
        const before = await c.current();

        const result = await c.ingest("SENTENCA", "sentenca-1");
        expect(result).toMatchObject({
          outcome: "NEEDS_REVIEW",
          event: {
            status: JUDICIAL_EVENT_STATUS.NEEDS_REVIEW,
            reviewNote: `NOT_ACCEPTED: nenhum workflow aceita SENTENCA (#${c.id} NOT_ACCEPTED).`,
          },
        });
        expect(await c.current()).toEqual(before);
      });
    });

    it("39. entrada mal formada é 400 antes de gravar; processo inexistente é 404", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await expect(c.ingest("laudo juntado", "x-1")).rejects.toMatchObject({
          code: "INVALID_JUDICIAL_EVENT",
          status: 400,
        });
        expect(
          await tx.judicialEvent.count({
            where: { processId: c.parties.process.id },
          }),
        ).toBe(0);
        await expect(
          ingestJudicialEvent(tx, {
            processId: 999_999_999,
            type: "INTIMACAO",
            source: "MANUAL",
            dedupeKey: "manual:x",
            occurredAt: NOW,
          }),
        ).rejects.toMatchObject({ code: "PROCESS_NOT_FOUND", status: 404 });
      });
    });

    it("36. caso PAUSED que aceitaria ⇒ NEEDS_REVIEW e o workflow não avança", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await toAguardar(c);
        await c.send(() => signals.global("SUSPEND", "s1"));
        const paused = await c.current();
        const history = await c.history();

        const result = await c.ingest("DECISAO_FINAL", "final-1");
        expect(result).toMatchObject({
          outcome: "NEEDS_REVIEW",
          event: {
            status: JUDICIAL_EVENT_STATUS.NEEDS_REVIEW,
            reviewNote: `PAUSED: caso #${c.id} está suspenso e aceitaria DECISAO_FINAL.`,
          },
        });
        expect(await c.current()).toEqual(paused);
        expect(await c.history()).toBe(history);
      });
    });

    it("37. aplicado ⇒ APPLIED + appliedInstanceId + appliedAt; histórico liga o evento sem copiar rawText", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await toAguardar(c);

        const result = await c.ingest("DECISAO_FINAL", "final-2");
        expect(result).toMatchObject({
          duplicate: false,
          outcome: "APPLIED",
          event: {
            status: JUDICIAL_EVENT_STATUS.APPLIED,
            appliedInstanceId: c.id,
            appliedAt: at(5),
            rawText: RAW_TEXT,
          },
          dispatch: { status: "APPLIED" },
        });
        expect(await c.current()).toMatchObject({
          status: "CLOSED",
          currentNodeKey: "ENCERRADO",
        });

        const row = await tx.workflowTransition.findFirstOrThrow({
          where: { judicialEventId: result.event.id },
        });
        expect(row).toMatchObject({
          instanceId: c.id,
          signalType: "JUDICIAL_EVENT",
          signalKey: `event:${result.event.id}`,
          source: "API",
          judicialEventId: result.event.id,
        });
        expect(row.payload).toMatchObject({
          signalPayload: {
            judicialEventId: result.event.id,
            occurredAt: at(-60).toISOString(),
            provider: "DJEN",
            data: { resumo: "Conteúdo normalizado" },
          },
        });
        expect(JSON.stringify(row.payload)).not.toContain(RAW_TEXT);
        // Campos com coluna própria (tipo, chave, origem, evento) não se
        // repetem nos metadados.
        expect(readTransitionMetadata(row.payload)?.signal).toEqual({
          eventType: "DECISAO_FINAL",
        });
      });
    });

    it("payload grande do evento não é duplicado no histórico", async () => {
      await inTest(async (tx) => {
        const { root } = await seed(tx);
        const c = await caseOn(tx, root);
        await toAguardar(c);
        const big = { texto: "x".repeat(MAX_SIGNAL_EVENT_DATA_BYTES + 1) };

        const result = await c.ingest("DECISAO_FINAL", "final-3", {
          payload: big,
        });
        expect(result.outcome).toBe("APPLIED");
        const row = await tx.workflowTransition.findFirstOrThrow({
          where: { judicialEventId: result.event.id },
        });
        expect(row.payload).toMatchObject({
          signalPayload: { dataOmitted: true },
        });
        expect(row.payload).not.toHaveProperty("signalPayload.data");
      });
    });
  },
);
