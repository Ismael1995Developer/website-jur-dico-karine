/**
 * Runtime 2B — subfluxos contra PostgreSQL REAL (ver test-support.ts).
 * SPAWN versionado pela versão do pai, sequence, vínculo pelo ledger,
 * CANCEL_SUBFLOW recursivo e "dispara e segue".
 */
import type { WorkflowDefinition, WorkflowInstance } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import type { WorkflowSignalInput } from "../engine/signals";
import { dispatchWorkflow } from "./dispatch";
import { startWorkflowInstance } from "./start";
import {
  CANCELED_BY_PARENT,
  WORKFLOW_INSTANCE_TARGET,
  cancelInstanceTree,
} from "./subflow";
import {
  COLETA_JSON,
  DB_TEST_OPTIONS,
  NOW,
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
import type { DispatchResult, Tx } from "./types";

type Applied = Extract<DispatchResult, { status: "APPLIED" }>;
function applied(result: DispatchResult): Applied {
  expect(result.status).toBe("APPLIED");
  return result as Applied;
}

describe.skipIf(!isLocalDb)(
  "runtime — subfluxos (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Raiz `sf-root` vN + filho `sf-exame` vN (+ neto `sf-coleta` vN). */
    async function seed(
      tx: Tx,
      opts: {
        version?: number;
        exameStatus?: "PUBLISHED" | "RETIRED" | "DRAFT";
        withColeta?: boolean;
      } = {},
    ) {
      const version = opts.version ?? 1;
      const root = await createDefinition(tx, {
        key: "sf-root",
        version,
        json: rootJson("sf-exame"),
      });
      const exame = await createDefinition(tx, {
        key: "sf-exame",
        version,
        json: exameJson(opts.withColeta ? "sf-coleta" : undefined),
        status: opts.exameStatus,
      });
      const coleta = opts.withColeta
        ? await createDefinition(tx, {
            key: "sf-coleta",
            version,
            json: COLETA_JSON,
          })
        : null;
      return { root, exame, coleta };
    }

    /** Caso raiz até o nó SUBFLOW EXAME (que dispara o filho). */
    async function toExame(tx: Tx, definition: WorkflowDefinition) {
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
      const send = (instanceId: number, signal: WorkflowSignalInput) =>
        dispatchWorkflow(
          tx,
          { instanceId, signal },
          { now: NOW, handlers: fakes.registry },
        );
      const id = started.instance.id;
      const avaliar = applied(
        await send(id, signals.taskDone(started.instance)),
      ).instance;
      await send(id, signals.answer(avaliar, "SIM"));
      const entered = applied(
        await send(
          id,
          signals.domain("EXAME_SOLICITADO", 1, {
            date: "2026-10-15T14:00:00.000Z",
          }),
        ),
      );
      return { parties, fakes, send, entered, root: entered.instance };
    }

    const childrenOf = (tx: Tx, parentInstanceId: number) =>
      tx.workflowInstance.findMany({
        where: { parentInstanceId },
        orderBy: { id: "asc" },
      });
    const reload = (tx: Tx, instance: WorkflowInstance) =>
      tx.workflowInstance.findUniqueOrThrow({ where: { id: instance.id } });

    it("18/23. SPAWN cria o filho herdando cliente/processo, e o ledger do pai aponta para ele", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef, exame } = await seed(tx);
        const { root, parties, entered } = await toExame(tx, rootDef);
        const [child] = await childrenOf(tx, root.id);

        expect(root).toMatchObject({ currentNodeKey: "EXAME", nodeVisit: 1 });
        expect(child).toMatchObject({
          definitionId: exame.id,
          parentInstanceId: root.id,
          subflowKey: "EXAME",
          sequence: 1,
          startedVia: "SUBFLOW",
          clientId: parties.client.id,
          processId: parties.process.id,
          attendanceId: null,
          rootProcessId: null,
          status: "ACTIVE",
          currentNodeKey: "AGUARDAR_LAUDO",
          nodeVisit: 1,
          lockVersion: 1,
        });
        // O filho tem histórico próprio (START) com o vínculo no payload.
        const childHistory = await tx.workflowTransition.findMany({
          where: { instanceId: child.id },
        });
        expect(childHistory).toEqual([
          expect.objectContaining({
            signalType: "START",
            toNodeKey: "AGUARDAR_LAUDO",
            payload: expect.objectContaining({
              signalPayload: {
                parentInstanceId: root.id,
                spawnRef: "subflow:EXAME:1",
              },
            }),
          }),
        ]);

        const spawn = await tx.workflowEffect.findUniqueOrThrow({
          where: {
            instanceId_effectKey: {
              instanceId: root.id,
              effectKey: "subflow:EXAME:1",
            },
          },
        });
        expect(spawn).toMatchObject({
          kind: "SPAWN_SUBFLOW",
          targetType: WORKFLOW_INSTANCE_TARGET,
          targetId: child.id,
          transitionId: entered.transitions[0].id,
        });
        expect(entered.effects).toContainEqual(
          expect.objectContaining({
            kind: "SPAWN_SUBFLOW",
            executed: true,
            targetId: child.id,
          }),
        );
      });
    });

    it("19. o filho usa a MESMA versão da definition do pai (nunca a mais recente)", async () => {
      await inRollback(prisma, async (tx) => {
        const v1 = await seed(tx, { version: 1 });
        const v2 = await seed(tx, { version: 2 });

        const onV1 = await toExame(tx, v1.root);
        const onV2 = await toExame(tx, v2.root);
        const [childV1] = await childrenOf(tx, onV1.root.id);
        const [childV2] = await childrenOf(tx, onV2.root.id);
        expect(childV1.definitionId).toBe(v1.exame.id);
        expect(childV2.definitionId).toBe(v2.exame.id);
      });
    });

    it("20. RETIRED segue dirigindo o caso que nasceu nela e gera subfluxo RETIRED da mesma versão; não abre caso novo", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef, exame } = await seed(tx, {
          exameStatus: "RETIRED",
        });
        const parties = await createCaseParties(tx);
        const fakes = fakeHandlers();
        const started = await startWorkflowInstance(
          tx,
          {
            requestKey: newRequestKey(),
            definitionId: rootDef.id,
            clientId: parties.client.id,
            startedVia: "MANUAL",
          },
          { now: NOW, handlers: fakes.registry },
        );
        await tx.workflowDefinition.update({
          where: { id: rootDef.id },
          data: { status: "RETIRED" },
        });

        const send = (signal: WorkflowSignalInput) =>
          dispatchWorkflow(
            tx,
            { instanceId: started.instance.id, signal },
            { now: NOW, handlers: fakes.registry },
          );
        let root = applied(
          await send(signals.taskDone(started.instance)),
        ).instance;
        root = applied(await send(signals.answer(root, "SIM"))).instance;
        await send(signals.domain("EXAME_SOLICITADO", 1));
        const [child] = await childrenOf(tx, root.id);
        expect(child.definitionId).toBe(exame.id);

        await expect(
          startWorkflowInstance(
            tx,
            {
              requestKey: newRequestKey(),
              definitionId: rootDef.id,
              clientId: parties.client.id,
              startedVia: "MANUAL",
            },
            { now: NOW, handlers: fakes.registry },
          ),
        ).rejects.toMatchObject({ code: "DEFINITION_NOT_STARTABLE" });
      });
    });

    it("21. DRAFT não inicia caso novo nem vira subfluxo", async () => {
      await inRollback(prisma, async (tx) => {
        const draft = await createDefinition(tx, {
          key: "sf-rascunho",
          version: 1,
          json: rootJson("sf-exame"),
          status: "DRAFT",
        });
        const parties = await createCaseParties(tx);
        await expect(
          startWorkflowInstance(
            tx,
            {
              requestKey: newRequestKey(),
              definitionId: draft.id,
              clientId: parties.client.id,
              startedVia: "MANUAL",
            },
            { now: NOW },
          ),
        ).rejects.toMatchObject({ code: "DEFINITION_NOT_STARTABLE" });
        expect(
          await tx.workflowInstance.count({
            where: { clientId: parties.client.id },
          }),
        ).toBe(0);

        const { root: rootDef } = await seed(tx, { exameStatus: "DRAFT" });
        await expect(toExame(tx, rootDef)).rejects.toMatchObject({
          code: "DEFINITION_NOT_EXECUTABLE",
        });
      });
    });

    it("22. definition filha ausente na mesma versão ⇒ erro de configuração (rollback coberto em transactions.integration)", async () => {
      await inRollback(prisma, async (tx) => {
        const rootDef = await createDefinition(tx, {
          key: "sf-root-sem-filho",
          version: 1,
          json: rootJson("sf-nao-existe"),
        });
        await expect(toExame(tx, rootDef)).rejects.toMatchObject({
          code: "SUBFLOW_DEFINITION_NOT_FOUND",
          details: { key: "sf-nao-existe", version: 1 },
        });
      });
    });

    it("sequence: novo spawn do mesmo subflowKey pega o próximo ordinal (REFAZER ⇒ 2)", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef } = await seed(tx);
        const { root, send } = await toExame(tx, rootDef);
        const [first] = await childrenOf(tx, root.id);
        // O filho termina em END com closeReason REFAZER; o runtime entrega
        // SUBFLOW_ENDED (outcome REFAZER) ao pai, que reentra em EXAME.
        const ended = applied(
          await send(first.id, signals.judicial("LAUDO_IMPUGNADO", 9001)),
        );
        expect(ended.subflowEnds).toEqual([
          expect.objectContaining({ status: "APPLIED", outcome: "REFAZER" }),
        ]);
        expect(await reload(tx, root)).toMatchObject({
          currentNodeKey: "EXAME",
          nodeVisit: 2,
        });
        const children = await childrenOf(tx, root.id);
        expect(
          children.map((c) => [c.sequence, c.status, c.currentNodeKey]),
        ).toEqual([
          [1, "CLOSED", "REFAZER"],
          [2, "ACTIVE", "AGUARDAR_LAUDO"],
        ]);
        // Encerramento normal do filho: nenhum cancelamento pedido.
        const redo = await tx.workflowEffect.findMany({
          where: {
            instanceId: root.id,
            transitionId: ended.subflowEnds[0].transitionIds[0],
          },
        });
        expect(redo.map((e) => e.kind)).toEqual(["SPAWN_SUBFLOW"]);
      });
    });

    it("24/25. CANCEL_SUBFLOW resolve o filho pelo ledger e o cancela sem apagar nada", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef } = await seed(tx);
        const { root, send } = await toExame(tx, rootDef);
        const [child] = await childrenOf(tx, root.id);

        const canceled = applied(
          await send(root.id, signals.global("CANCEL_CASE", "req-1")),
        );
        expect(canceled.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "CANCELADO",
          currentNodeKey: "CANCELADO",
        });
        expect(canceled.effects).toEqual([
          expect.objectContaining({
            effectKey: "subflow:EXAME:1:cancel",
            kind: "CANCEL_SUBFLOW",
            executed: true,
            targetType: WORKFLOW_INSTANCE_TARGET,
            targetId: child.id,
          }),
        ]);

        const after = await reload(tx, child);
        expect(after).toMatchObject({
          status: "CANCELED",
          closeReason: CANCELED_BY_PARENT,
          closedAt: NOW,
          currentNodeKey: "AGUARDAR_LAUDO",
          lockVersion: child.lockVersion + 1,
        });
        expect(after.closeNote).toContain(`#${root.id}`);
        expect(
          await tx.workflowTransition.count({
            where: { instanceId: child.id },
          }),
        ).toBe(1);
      });
    });

    it("MANUAL_OVERRIDE que abandona o SUBFLOW também cancela o filho", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef } = await seed(tx);
        const { root, send } = await toExame(tx, rootDef);
        await send(root.id, {
          type: "MANUAL_OVERRIDE",
          signalKey: "override:req-5",
          targetNodeKey: "AGUARDAR",
          reason: "Exame dispensado",
          source: "USER",
        });
        const [child] = await childrenOf(tx, root.id);
        expect(child.status).toBe("CANCELED");
      });
    });

    it("26. cancelar de novo é idempotente (filho já terminal não muda)", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef } = await seed(tx);
        const { root, send } = await toExame(tx, rootDef);
        await send(root.id, signals.global("CANCEL_CASE", "req-1"));
        const [child] = await childrenOf(tx, root.id);

        expect(
          await cancelInstanceTree(tx, child.id, {
            now: NOW,
            actorId: null,
            note: "de novo",
          }),
        ).toEqual([]);
        expect(await reload(tx, child)).toEqual(child);

        const retry = await send(
          root.id,
          signals.global("CANCEL_CASE", "req-1"),
        );
        expect(retry.status).toBe("ALREADY_APPLIED");
        expect(await reload(tx, child)).toEqual(child);
      });
    });

    it("27. cancelamento é recursivo: descendente vivo não fica órfão", async () => {
      await inRollback(prisma, async (tx) => {
        const { root: rootDef, coleta } = await seed(tx, { withColeta: true });
        const { root, send } = await toExame(tx, rootDef);
        const [child] = await childrenOf(tx, root.id);
        const [grandchild] = await childrenOf(tx, child.id);
        expect(grandchild).toMatchObject({
          definitionId: coleta!.id,
          subflowKey: "COLETA",
          sequence: 1,
          processId: root.processId,
          status: "ACTIVE",
        });

        await send(root.id, signals.global("CANCEL_CASE", "req-1"));
        const [childAfter, grandchildAfter] = await Promise.all([
          reload(tx, child),
          reload(tx, grandchild),
        ]);
        expect(childAfter.status).toBe("CANCELED");
        expect(grandchildAfter).toMatchObject({
          status: "CANCELED",
          closeReason: CANCELED_BY_PARENT,
        });
        expect(grandchildAfter.closeNote).toContain(`#${child.id}`);
      });
    });

    it("28. 'dispara e segue' não é cancelado quando o pai muda de nó; várias do mesmo tipo ganham sequence 1, 2", async () => {
      await inRollback(prisma, async (tx) => {
        const pericias = await createDefinition(tx, {
          key: "sf-pericias",
          version: 1,
          json: periciasJson("sf-exame"),
        });
        await createDefinition(tx, {
          key: "sf-exame",
          version: 1,
          json: exameJson(),
        });
        const parties = await createCaseParties(tx);
        const fakes = fakeHandlers();
        const started = await startWorkflowInstance(
          tx,
          {
            requestKey: newRequestKey(),
            definitionId: pericias.id,
            clientId: parties.client.id,
            startedVia: "MANUAL",
          },
          { now: NOW, handlers: fakes.registry },
        );
        const send = (signal: WorkflowSignalInput) =>
          dispatchWorkflow(
            tx,
            { instanceId: started.instance.id, signal },
            { now: NOW, handlers: fakes.registry },
          );

        const spawned = applied(await send(signals.taskDone(started.instance)));
        const children = await childrenOf(tx, started.instance.id);
        expect(children.map((c) => [c.subflowKey, c.sequence])).toEqual([
          ["EXAME", 1],
          ["EXAME", 2],
        ]);
        expect(spawned.effects.map((e) => [e.effectKey, e.targetId])).toEqual([
          ["on:task:1:done:pericia-medica", children[0].id],
          ["on:task:1:done:pericia-tecnica", children[1].id],
        ]);

        // Mudança comum de nó: ninguém pede cancelamento e os filhos seguem.
        // (O fim do caso raiz cancela — ver root-closure.integration.test.ts.)
        const moved = applied(await send(signals.domain("REVISAR", 1)));
        expect(moved.instance).toMatchObject({
          status: "ACTIVE",
          currentNodeKey: "REVISAO",
        });
        expect(moved.effects).toEqual([]);
        expect(
          (await childrenOf(tx, started.instance.id)).map((c) => c.status),
        ).toEqual(["ACTIVE", "ACTIVE"]);
      });
    });
  },
);
