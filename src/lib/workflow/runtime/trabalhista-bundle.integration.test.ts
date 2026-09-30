/**
 * Bundle Trabalhista v1 no runtime, contra PostgreSQL REAL (ver
 * test-support.ts). As quatro definitions são criadas DENTRO da transação de
 * teste (sempre desfeita) — nada é publicado de verdade (isso é a Rodada 3D).
 * Handlers de módulos jurídicos são os falsos em memória: nenhuma
 * LegalAction/Hearing/lembrete real é criado.
 */
import type { WorkflowDefinition, WorkflowInstance } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import type { JsonObject } from "../definition/types";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignalInput } from "../engine/signals";
import { TRABALHISTA_BUNDLE } from "../templates/trabalhista";
import { dispatchWorkflow } from "./dispatch";
import { ingestJudicialEvent } from "./judicial-events";
import { startWorkflowInstance } from "./start";
import { CANCELED_BY_PARENT } from "./subflow";
import {
  DB_TEST_OPTIONS,
  FAKE_KINDS,
  NOW,
  createCaseParties,
  createDefinition,
  createTestPrisma,
  fakeHandlers,
  inRollback,
  isLocalDb,
  newRequestKey,
  signals,
  started,
} from "./test-support";
import type { DispatchResult, Tx } from "./types";

type Applied = Extract<DispatchResult, { status: "APPLIED" }>;
function applied(result: DispatchResult): Applied {
  expect(result.status).toBe("APPLIED");
  return result as Applied;
}

const DATA_AUDIENCIA = {
  dataHora: "2026-11-10T14:00:00.000Z",
  tipo: "INSTRUCAO",
  local: "1ª Vara do Trabalho",
  modalidade: "PRESENCIAL",
  link: null,
};

const answer = (
  instance: WorkflowInstance,
  optionKey: string,
  extra: { otherText?: string; payload?: JsonObject } = {},
): WorkflowSignalInput => ({
  type: "DECISION_ANSWERED",
  signalKey: workflowKeys.decision(instance.currentNodeKey, instance.nodeVisit),
  nodeKey: instance.currentNodeKey,
  nodeVisit: instance.nodeVisit,
  optionKey,
  source: "USER",
  ...extra,
});

const domain = (
  eventType: string,
  id: number,
  payload: JsonObject = {},
): WorkflowSignalInput => ({
  type: "DOMAIN_EVENT",
  signalKey: workflowKeys.domainEvent(eventType, id),
  eventType,
  payload,
  source: "SYSTEM",
});

describe.skipIf(!isLocalDb)(
  "runtime — bundle Trabalhista v1 com handlers falsos (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    async function setup(tx: Tx, fase?: string) {
      const definitions = new Map<string, WorkflowDefinition>();
      for (const def of TRABALHISTA_BUNDLE.definitions) {
        definitions.set(
          def.key,
          await createDefinition(tx, {
            key: def.key,
            version: def.version,
            json: def.definition as Record<string, unknown>,
          }),
        );
      }
      const parties = await createCaseParties(tx);
      const fakes = fakeHandlers();
      const runtime = { now: NOW, handlers: fakes.registry };
      const { instance: root } = started(
        await startWorkflowInstance(
          tx,
          {
            requestKey: newRequestKey(),
            definitionId: definitions.get("trabalhista")!.id,
            clientId: parties.client.id,
            processId: parties.process.id,
            startedVia: "ATTENDANCE",
            ...(fase && { context: { entrada: { fase } } }),
          },
          runtime,
        ),
      );
      let seq = 0;
      const send = (instanceId: number, signal: WorkflowSignalInput) =>
        dispatchWorkflow(tx, { instanceId, signal }, runtime);
      const ingest = (type: string, payload: JsonObject = {}) =>
        ingestJudicialEvent(
          tx,
          {
            processId: parties.process.id,
            type,
            source: "MANUAL",
            dedupeKey: `manual:${type}:${++seq}`,
            occurredAt: NOW,
            payload,
          },
          runtime,
        );
      const reload = (id = root.id) =>
        tx.workflowInstance.findUniqueOrThrow({ where: { id } });
      const children = (subflowKey?: string) =>
        tx.workflowInstance.findMany({
          where: {
            parentInstanceId: root.id,
            ...(subflowKey && { subflowKey }),
          },
          orderBy: { id: "asc" },
        });
      return {
        definitions,
        parties,
        fakes,
        root,
        send,
        ingest,
        reload,
        children,
      };
    }
    type Setup = Awaited<ReturnType<typeof setup>>;

    /** Na fase de conhecimento: uma audiência e uma perícia designadas, e a
     * sentença desfavorável com recurso ⇒ três incidentes vivos. */
    async function withIncidents(s: Setup) {
      await s.ingest("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA);
      await s.ingest("PERICIA_DESIGNADA", {
        tipo: "MEDICA",
        dataHora: "2026-11-20T09:00:00.000Z",
      });
      await s.ingest("SENTENCA");
      await s.send(s.root.id, answer(await s.reload(), "DESFAVORAVEL"));
      await s.send(
        s.root.id,
        answer(await s.reload(), "RECORRER", {
          payload: { tipo: "ORDINARIO" },
        }),
      );
      const [audiencia] = await s.children("AUDIENCIA");
      const [pericia] = await s.children("PERICIA");
      const [recurso] = await s.children("RECURSO");
      return { audiencia, pericia, recurso };
    }

    it("1. start trabalhista v1 e caminho até o conhecimento (tarefas só em fakes)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx);
        expect(s.root).toMatchObject({
          currentNodeKey: "ANALISE_VIABILIDADE",
          boardColumn: "ANALISE",
          definitionId: s.definitions.get("trabalhista")!.id,
        });
        await s.send(s.root.id, answer(s.root, "SEGUIR"));
        await s.send(s.root.id, signals.taskDone(await s.reload(), 1)); // documentos
        await s.send(s.root.id, {
          ...signals.taskDone(await s.reload(), 2), // contratação
          payload: {
            contractId: 1,
            processId: s.parties.process.id,
            procuracao: true,
            hipossuficiencia: true,
          },
        });
        await s.send(s.root.id, signals.taskDone(await s.reload(), 3)); // inicial
        await s.send(s.root.id, answer(await s.reload(), "APROVADA"));
        await s.send(s.root.id, {
          ...signals.taskDone(await s.reload(), 4), // protocolo
          payload: { rito: "SUMARISSIMO", segredoJustica: true },
        });

        const root = await s.reload();
        expect(root).toMatchObject({
          currentNodeKey: "FASE_CONHECIMENTO",
          boardColumn: "EM_ANDAMENTO",
          context: {
            analise: { decisao: "SEGUIR", observacao: null },
            contratacao: {
              contractId: 1,
              processId: s.parties.process.id,
              procuracao: true,
              hipossuficiencia: true,
            },
            revisaoInicial: { resultado: "APROVADA" },
            processo: { rito: "SUMARISSIMO", segredoJustica: true },
          },
        });
        expect(s.fakes.calls.map((c) => [c.kind, c.effectKey])).toEqual([
          ["CREATE_TASK", "task:DOCUMENTOS_INICIAIS:1"],
          ["CREATE_TASK", "task:CONTRATACAO:1"],
          ["CREATE_REMINDER", "on:task:2:done:conferir-honorarios"],
          ["CREATE_TASK", "task:ELABORAR_INICIAL:1"],
          ["CREATE_TASK", "task:PROTOCOLAR_INICIAL:1"],
        ]);
      });
    });

    it("2/3/4/5. audiência, perícia e recurso nascem com o contexto declarado, todos na versão 1 do bundle", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, "CONHECIMENTO");
        const { audiencia, pericia, recurso } = await withIncidents(s);

        expect(audiencia).toMatchObject({
          currentNodeKey: "PREPARAR_AUDIENCIA_INSTRUCAO",
          context: {
            audiencia: {
              origem: "EVENTO_JUDICIAL",
              judicialEventId: expect.any(Number),
              ...DATA_AUDIENCIA,
            },
          },
        });
        expect(pericia).toMatchObject({
          currentNodeKey: "PREPARAR_PERICIA",
          context: {
            pericia: {
              origem: "EVENTO_JUDICIAL",
              designada: true,
              tipo: "MEDICA",
              dataHora: "2026-11-20T09:00:00.000Z",
            },
          },
        });
        expect(recurso).toMatchObject({
          currentNodeKey: "ELABORAR_RECURSO",
          context: {
            recurso: {
              origem: "SENTENCA",
              modo: "INTERPOSTO",
              tipo: "ORDINARIO",
            },
          },
        });
        expect((await s.reload()).currentNodeKey).toBe("FASE_RECURSAL");

        // 5. Cada filho usa a definition da MESMA versão do pai.
        for (const [child, key] of [
          [audiencia, "audiencia"],
          [pericia, "pericia"],
          [recurso, "recurso"],
        ] as const) {
          const definition = s.definitions.get(key)!;
          expect(child.definitionId, key).toBe(definition.id);
          expect(definition.version).toBe(
            s.definitions.get("trabalhista")!.version,
          );
        }
        // A audiência vinda de evento pediu a Hearing (handler falso).
        expect(
          s.fakes.calls
            .filter((c) => c.instanceId === audiencia.id)
            .map((c) => c.kind),
        ).toEqual(["CREATE_HEARING", "CREATE_TASK"]);
      });
    });

    it("6. END da raiz cancela os subfluxos ainda vivos", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, "CONHECIMENTO");
        const incidents = Object.values(await withIncidents(s));
        const closed = applied(
          await s.send(s.root.id, {
            type: "GLOBAL_ACTION",
            signalKey: workflowKeys.globalAction("DESISTENCIA", "req-1"),
            action: "DESISTENCIA",
            payload: { motivo: "Cliente desistiu", origem: "CLIENTE" },
            source: "USER",
          }),
        );
        expect(closed.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "DESISTENCIA",
        });
        for (const child of incidents) {
          expect(await s.reload(child.id)).toMatchObject({
            status: "CANCELED",
            closeReason: CANCELED_BY_PARENT,
          });
        }
        expect(closed.subflowEnds).toEqual([]);
      });
    });

    it("7. audiência que termina normalmente propaga o resultado à raiz (PERICIA ⇒ nova perícia)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, "CONHECIMENTO");
        await s.ingest("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA);
        const [audiencia] = await s.children("AUDIENCIA");
        await s.send(audiencia.id, signals.taskDone(audiencia, 1));
        await s.send(audiencia.id, domain("AUDIENCIA_REALIZADA", audiencia.id));
        const ended = applied(
          await s.send(
            audiencia.id,
            answer(await s.reload(audiencia.id), "PERICIA"),
          ),
        );

        expect(await s.reload(audiencia.id)).toMatchObject({
          status: "CLOSED",
          closeReason: "PERICIA",
        });
        expect(ended.subflowEnds).toEqual([
          expect.objectContaining({
            parentInstanceId: s.root.id,
            outcome: "PERICIA",
            status: "APPLIED",
          }),
        ]);
        const [pericia] = await s.children("PERICIA");
        expect(pericia).toMatchObject({
          currentNodeKey: "AGUARDANDO_DESIGNACAO",
          context: {
            pericia: { origem: "AUDIENCIA", audienciaInstanceId: audiencia.id },
          },
        });

        // A designação chega como evento e vai para ESSA perícia (filhas
        // primeiro) — a raiz não abre uma segunda.
        const designada = await s.ingest("PERICIA_DESIGNADA", {
          tipo: "MEDICA",
        });
        expect(designada).toMatchObject({
          outcome: "APPLIED",
          event: { appliedInstanceId: pericia.id },
        });
        expect(await s.reload(pericia.id)).toMatchObject({
          currentNodeKey: "PREPARAR_PERICIA",
        });
        expect(await s.children("PERICIA")).toHaveLength(1);
      });
    });

    it("8/9. acordo quitado encerra a raiz e cancela os incidentes; nenhum handler real é chamado", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await setup(tx, "CONHECIMENTO");
        const counts = async () => ({
          legalActions: await tx.legalAction.count({
            where: { clientId: s.parties.client.id },
          }),
          hearings: await tx.hearing.count({
            where: { processId: s.parties.process.id },
          }),
          reminders: await tx.entityReminder.count(),
        });
        const before = await counts();

        await s.ingest("AUDIENCIA_DESIGNADA", DATA_AUDIENCIA);
        const [audiencia] = await s.children("AUDIENCIA");
        await s.send(
          s.root.id,
          domain("ACORDO_REGISTRADO", 77, { agreementId: 77 }),
        );
        expect(await s.reload()).toMatchObject({
          currentNodeKey: "AGUARDANDO_QUITACAO",
          context: {
            acordo: {
              faseOrigem: "EM_ANDAMENTO",
              nodeOrigem: "FASE_CONHECIMENTO",
              agreementId: 77,
            },
          },
        });

        const closed = applied(
          await s.send(s.root.id, domain("ACORDO_QUITADO", 77)),
        );
        expect(closed.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "ACORDO_QUITADO",
        });
        expect(closed.decision.effects).toEqual([
          expect.objectContaining({
            kind: "SET_PROCESS_STATUS",
            params: { status: "finalizado" },
          }),
        ]);
        expect(await s.reload(audiencia.id)).toMatchObject({
          status: "CANCELED",
        });

        // 9. Só handlers falsos: nada real foi criado nos módulos.
        expect(
          s.fakes.calls.every((c) =>
            (FAKE_KINDS as readonly string[]).includes(c.kind),
          ),
        ).toBe(true);
        expect(s.fakes.calls.map((c) => c.kind)).toEqual(
          expect.arrayContaining([
            "CREATE_HEARING",
            "CREATE_REMINDER",
            "SET_PROCESS_STATUS",
          ]),
        );
        expect(await counts()).toEqual(before);
        expect(
          (
            await tx.process.findUniqueOrThrow({
              where: { id: s.parties.process.id },
            })
          ).status,
        ).toBe("pre_protocolo");
      });
    });
  },
);
