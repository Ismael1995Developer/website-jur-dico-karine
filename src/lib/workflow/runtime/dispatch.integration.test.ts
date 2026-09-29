/**
 * Runtime 2B — START e dispatch contra PostgreSQL REAL (ver test-support.ts).
 * Pulado sem WORKFLOW_DB_TEST_URL. Cada teste roda numa transação desfeita
 * e passa o TransactionClient ao runtime (que compõe a transação dele).
 *
 *   WORKFLOW_DB_TEST_URL="postgresql://karine:<senha do docker-compose.dev.yml>@127.0.0.1:5433/karine_workflow_test?schema=public" \
 *     npx vitest run src/lib/workflow/runtime
 */
import { afterAll, describe, expect, it } from "vitest";
import type { JsonObject } from "../definition/types";
import { WorkflowConcurrencyError } from "../engine/errors";
import type { WorkflowSignalInput } from "../engine/signals";
import { dispatchWorkflow } from "./dispatch";
import { readTransitionMetadata, reconstructVisits } from "./metadata";
import { startWorkflowInstance } from "./start";
import {
  AUTO_START_JSON,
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
  rootJson,
  signals,
  started as startedCase,
} from "./test-support";
import type { DispatchResult, Tx } from "./types";

type Applied = Extract<DispatchResult, { status: "APPLIED" }>;
function applied(result: DispatchResult): Applied {
  expect(result.status).toBe("APPLIED");
  return result as Applied;
}

describe.skipIf(!isLocalDb)(
  "runtime — START e dispatch (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Caso raiz do fixture genérico em COLETAR, com handlers fake. */
    async function setup(tx: Tx, context: JsonObject = {}) {
      const definition = await createDefinition(tx, {
        key: "dp-root",
        version: 1,
        json: rootJson("dp-exame"),
      });
      await createDefinition(tx, {
        key: "dp-exame",
        version: 1,
        json: exameJson(),
      });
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
          context,
        },
        { now: NOW, handlers: fakes.registry },
      );
      const instanceId = started.instance.id;
      return {
        definition,
        parties,
        fakes,
        started,
        instanceId,
        send: (
          signal: WorkflowSignalInput,
          opts: { now?: Date; expectedLockVersion?: number } = {},
        ) =>
          dispatchWorkflow(
            tx,
            {
              instanceId,
              signal,
              expectedLockVersion: opts.expectedLockVersion,
            },
            { now: opts.now ?? NOW, handlers: fakes.registry },
          ),
        current: () =>
          tx.workflowInstance.findUniqueOrThrow({ where: { id: instanceId } }),
        history: () =>
          tx.workflowTransition.findMany({
            where: { instanceId },
            orderBy: { id: "asc" },
          }),
        ledger: () =>
          tx.workflowEffect.findMany({
            where: { instanceId },
            orderBy: { id: "asc" },
          }),
      };
    }
    type Setup = Awaited<ReturnType<typeof setup>>;

    /** COLETAR → (tarefa) → AVALIAR. */
    async function atAvaliar(s: Setup) {
      return applied(await s.send(signals.taskDone(await s.current(), 1)))
        .instance;
    }

    it("1. START cria a instância já no estado final, com histórico e efeitos", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, { prioridade: "ALTA" });
        expect(s.started.instance).toMatchObject({
          definitionId: s.definition.id,
          clientId: s.parties.client.id,
          processId: s.parties.process.id,
          rootProcessId: s.parties.process.id,
          parentInstanceId: null,
          subflowKey: null,
          sequence: 1,
          startedVia: "ATTENDANCE",
          status: "ACTIVE",
          currentNodeKey: "COLETAR",
          boardColumn: "COLETA",
          nodeVisit: 1,
          lockVersion: 1,
          nodeEnteredAt: NOW,
          context: { prioridade: "ALTA" },
        });

        const [startRow, ...rest] = await s.history();
        expect(rest).toEqual([]);
        expect(startRow).toMatchObject({
          signalType: "START",
          signalKey: "start",
          fromNodeKey: null,
          toNodeKey: "COLETAR",
          source: "SYSTEM",
        });
        expect(readTransitionMetadata(startRow.payload)).toMatchObject({
          stepIndex: 0,
          toNodeVisit: 1,
          enteredNode: true,
          definitionId: s.definition.id,
          signalHash: expect.stringMatching(/^sha256:/),
        });
        expect(
          (await s.ledger()).map((e) => [e.effectKey, e.kind, e.transitionId]),
        ).toEqual([
          ["task:COLETAR:1", "CREATE_TASK", startRow.id],
          ["enter:COLETAR:1:lembrete-coleta", "CREATE_REMINDER", startRow.id],
        ]);
        expect(s.fakes.calls.map((c) => c.effectKey)).toEqual([
          "task:COLETAR:1",
          "enter:COLETAR:1:lembrete-coleta",
        ]);
      });
    });

    it("2. START persiste todos os passos AUTO, em ordem", async () => {
      await inRollback(prisma, async (tx) => {
        const definition = await createDefinition(tx, {
          key: "dp-auto",
          version: 1,
          json: AUTO_START_JSON,
        });
        const { client } = await createCaseParties(tx);
        const { instance, transitions } = startedCase(
          await startWorkflowInstance(
            tx,
            {
              requestKey: newRequestKey(),
              definitionId: definition.id,
              clientId: client.id,
              startedVia: "MANUAL",
            },
            { now: NOW },
          ),
        );
        expect(instance).toMatchObject({
          currentNodeKey: "ESPERAR",
          boardColumn: "ESPERA",
          nodeVisit: 1,
          lockVersion: 1,
          processId: null,
          rootProcessId: null,
          context: { classificado: true },
        });
        const rows = await tx.workflowTransition.findMany({
          where: { instanceId: instance.id },
          orderBy: { id: "asc" },
        });
        expect(rows.map((r) => r.id)).toEqual(transitions.map((t) => t.id));
        expect(
          rows.map((r) => [
            r.signalType,
            r.signalKey,
            r.fromNodeKey,
            r.toNodeKey,
          ]),
        ).toEqual([
          ["START", "start", null, "ROTEAR"],
          ["AUTO", "start#auto:1", "ROTEAR", "CLASSIFICAR"],
          ["AUTO", "start#auto:2", "CLASSIFICAR", "ESPERAR"],
        ]);
        expect(
          rows.map((r) => readTransitionMetadata(r.payload)!.stepIndex),
        ).toEqual([0, 1, 2]);
      });
    });

    it("3/13. dispatch grava uma transition por passo (sinal + AUTO), ordem por id e stepIndex", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, { prioridade: "ALTA" });
        const avaliar = await atAvaliar(s);
        const result = applied(await s.send(signals.answer(avaliar, "SIM")));

        expect(
          result.transitions.map((t) => [
            t.signalType,
            t.signalKey,
            t.fromNodeKey,
            t.toNodeKey,
            t.optionKey,
          ]),
        ).toEqual([
          [
            "DECISION_ANSWERED",
            "decision:AVALIAR:1",
            "AVALIAR",
            "ROTEAR",
            "SIM",
          ],
          [
            "AUTO",
            "decision:AVALIAR:1#auto:1",
            "ROTEAR",
            "MARCAR_URGENTE",
            null,
          ],
          [
            "AUTO",
            "decision:AVALIAR:1#auto:2",
            "MARCAR_URGENTE",
            "AGUARDAR",
            null,
          ],
        ]);
        const ids = result.transitions.map((t) => t.id);
        expect(ids).toEqual([...ids].sort((a, b) => a - b));
        expect(
          result.transitions.map((t) => {
            const meta = readTransitionMetadata(t.payload)!;
            return [meta.stepIndex, meta.rootSignalKey];
          }),
        ).toEqual([
          [0, "decision:AVALIAR:1"],
          [1, "decision:AVALIAR:1"],
          [2, "decision:AVALIAR:1"],
        ]);
        expect((await s.history()).slice(-3).map((t) => t.id)).toEqual(ids);

        // O efeito vai para o ledger ligado ao passo que o pediu.
        const deadline = (await s.ledger()).find(
          (e) => e.kind === "CREATE_DEADLINE",
        );
        expect(deadline).toMatchObject({
          effectKey: "on:decision:AVALIAR:1#auto:2:prazo-interno",
          transitionId: ids[2],
        });
        expect(result.instance).toMatchObject({
          currentNodeKey: "AGUARDAR",
          context: { urgente: true },
        });
      });
    });

    it("4/5. lifecycle não cria visita falsa; visits vêm do payload, não de COUNT(toNodeKey)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const avaliar = await atAvaliar(s);
        await s.send(signals.answer(avaliar, "NAO")); // COLETAR, visita 2
        await s.send(signals.global("SUSPEND", "s1"));
        await s.send(signals.global("RESUME", "r1"));

        const coletar = await s.current();
        expect(coletar).toMatchObject({
          currentNodeKey: "COLETAR",
          nodeVisit: 2,
          status: "ACTIVE",
        });
        const rows = await s.history();
        expect(rows.filter((r) => r.toNodeKey === "COLETAR")).toHaveLength(4);
        expect(reconstructVisits(rows)).toEqual({ COLETAR: 2, AVALIAR: 1 });
        expect(
          rows.slice(-2).map((r) => readTransitionMetadata(r.payload)),
        ).toEqual([
          expect.objectContaining({
            lifecycle: "SUSPEND",
            enteredNode: false,
            toNodeVisit: 2,
          }),
          expect.objectContaining({
            lifecycle: "RESUME",
            enteredNode: false,
            toNodeVisit: 2,
          }),
        ]);

        // Estado reconstruído certo: a tarefa da visita 2 conclui, e AVALIAR
        // entra na visita 2 (não 3/4).
        const next = applied(await s.send(signals.taskDone(coletar, 2)));
        expect(next.instance).toMatchObject({
          currentNodeKey: "AVALIAR",
          nodeVisit: 2,
        });
      });
    });

    it("6. SUSPEND/RESUME preservam nodeEnteredAt; entrar em nó atualiza", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await s.send(signals.global("SUSPEND", "s1"), { now: at(10) });
        expect((await s.current()).nodeEnteredAt).toEqual(NOW);
        await s.send(signals.global("RESUME", "r1"), { now: at(20) });
        expect((await s.current()).nodeEnteredAt).toEqual(NOW);
        await s.send(signals.taskDone(await s.current()), { now: at(30) });
        expect((await s.current()).nodeEnteredAt).toEqual(at(30));
      });
    });

    it("7. lockVersion incrementa UMA vez por dispatch (mesmo com vários passos)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, { prioridade: "ALTA" });
        expect(s.started.instance.lockVersion).toBe(1);
        const avaliar = await atAvaliar(s);
        expect(avaliar.lockVersion).toBe(2);
        const result = applied(await s.send(signals.answer(avaliar, "SIM")));
        expect(result.transitions).toHaveLength(3);
        expect(result.instance.lockVersion).toBe(3);
      });
    });

    it("8. expectedLockVersion divergente ⇒ WorkflowConcurrencyError e nada muda", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const before = await s.current();
        await expect(
          s.send(signals.taskDone(before), { expectedLockVersion: 0 }),
        ).rejects.toBeInstanceOf(WorkflowConcurrencyError);
        expect(await s.current()).toEqual(before);
        expect(await s.history()).toHaveLength(1);

        const ok = await s.send(signals.taskDone(before), {
          expectedLockVersion: before.lockVersion,
        });
        expect(ok.status).toBe("APPLIED");
      });
    });

    it("10. mesma signalKey + mesmo conteúdo ⇒ ALREADY_APPLIED, sem novos efeitos/histórico", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const avaliar = await atAvaliar(s);
        const first = applied(await s.send(signals.answer(avaliar, "NAO")));
        const counts = async () => ({
          calls: s.fakes.calls.length,
          history: (await s.history()).length,
          ledger: (await s.ledger()).length,
        });
        const before = await counts();

        const retry = await s.send(signals.answer(avaliar, "NAO"), {
          now: at(60),
        });
        expect(retry).toMatchObject({
          status: "ALREADY_APPLIED",
          originalTransitionId: first.transitions[0].id,
          instance: { lockVersion: first.instance.lockVersion },
        });
        expect(await counts()).toEqual(before);
      });
    });

    it("11. mesma signalKey com outro conteúdo ⇒ IDEMPOTENCY_KEY_REUSED (inclusive chave de passo AUTO)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, { prioridade: "ALTA" });
        const coletar = await s.current();
        await s.send(signals.taskDone(coletar, 1));
        await expect(
          s.send({
            ...signals.taskDone(coletar, 1),
            payload: { obs: "outro" },
          }),
        ).rejects.toMatchObject({
          code: "IDEMPOTENCY_KEY_REUSED",
          status: 409,
        });

        await s.send(signals.answer(await s.current(), "SIM"));
        await expect(
          s.send({
            type: "DOMAIN_EVENT",
            signalKey: "decision:AVALIAR:1#auto:1",
            eventType: "EXAME_SOLICITADO",
            source: "SYSTEM",
          }),
        ).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
      });
    });

    it("12. retry idempotente é reconhecido ANTES do expectedLockVersion defasado", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const coletar = await s.current();
        const signal = signals.taskDone(coletar);
        applied(await s.send(signal, { expectedLockVersion: 1 }));

        // Mesma requisição, tela ainda com lockVersion 1 (banco já em 2).
        const retry = await s.send(signal, { expectedLockVersion: 1 });
        expect(retry.status).toBe("ALREADY_APPLIED");
        // Outra requisição com a versão defasada continua sendo conflito.
        await expect(
          s.send(signals.global("SUSPEND", "s1"), { expectedLockVersion: 1 }),
        ).rejects.toBeInstanceOf(WorkflowConcurrencyError);
      });
    });

    it("14. ledger: cada efeito roda o handler exatamente uma vez", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, { prioridade: "ALTA" });
        const avaliar = await atAvaliar(s);
        await s.send(signals.answer(avaliar, "SIM"));
        const keys = s.fakes.calls.map((c) => c.effectKey);
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys).toEqual((await s.ledger()).map((e) => e.effectKey));
        expect(keys).toEqual([
          "task:COLETAR:1",
          "enter:COLETAR:1:lembrete-coleta",
          "on:decision:AVALIAR:1#auto:2:prazo-interno",
        ]);
      });
    });

    it("15. efeito já registrado no ledger NÃO roda o handler de novo", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        const avaliar = await atAvaliar(s);
        const [startRow] = await s.history();
        await tx.workflowEffect.create({
          data: {
            instanceId: s.instanceId,
            transitionId: startRow.id,
            effectKey: "task:COLETAR:2",
            kind: "CREATE_TASK",
            targetType: "PRE_EXISTENTE",
            targetId: 99,
          },
        });

        const result = applied(await s.send(signals.answer(avaliar, "NAO")));
        expect(result.effects.map((e) => [e.effectKey, e.executed])).toEqual([
          ["task:COLETAR:2", false],
          ["enter:COLETAR:2:lembrete-coleta", true],
        ]);
        expect(s.fakes.calls.map((c) => c.effectKey)).not.toContain(
          "task:COLETAR:2",
        );
        expect(
          (await s.ledger()).find((e) => e.effectKey === "task:COLETAR:2"),
        ).toMatchObject({ targetType: "PRE_EXISTENTE", targetId: 99 });
      });
    });

    it("caso raiz: um por processo (ROOT_ALREADY_EXISTS antes de gravar)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        await expect(
          startWorkflowInstance(
            tx,
            {
              requestKey: newRequestKey(),
              definitionId: s.definition.id,
              clientId: s.parties.client.id,
              processId: s.parties.process.id,
              startedVia: "MANUAL",
            },
            { now: NOW, handlers: s.fakes.registry },
          ),
        ).rejects.toMatchObject({ code: "ROOT_ALREADY_EXISTS", status: 409 });
      });
    });
  },
);
