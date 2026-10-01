/**
 * Runtime 2B — SUBFLOW_ENDED automático contra PostgreSQL REAL (ver
 * test-support.ts): a filha que chega a END avisa o pai na mesma transação,
 * uma única vez, com o closeReason do END como outcome; cascata neto → filho
 * → raiz; cancelamento não conta como conclusão. O rollback com commit real
 * fica em transactions.integration.test.ts.
 */
import { afterAll, describe, expect, it } from "vitest";
import { resolveRuntimeContext } from "./create-instance";
import { drainSubflowEnds } from "./dispatch";
import { readTransitionMetadata } from "./metadata";
import { subflowEndedSignal } from "./subflow-end";
import {
  COLETA_JSON,
  DB_TEST_OPTIONS,
  NOW,
  createTestPrisma,
  etapaJson,
  inRollback,
  instantaneoJson,
  isLocalDb,
  periciasJson,
  signals,
  subflowCase,
} from "./test-support";
import type { DispatchResult, Tx } from "./types";

type Applied = Extract<DispatchResult, { status: "APPLIED" }>;
function applied(result: DispatchResult): Applied {
  expect(result.status).toBe("APPLIED");
  return result as Applied;
}

type Json = Record<string, unknown>;

describe.skipIf(!isLocalDb)(
  "runtime — SUBFLOW_ENDED automático (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    const caseWith = (
      tx: Tx,
      opts: { root?: Json; child?: Json; grandchild?: Json } = {},
    ) => subflowCase(tx, { prefix: "se", ...opts });

    it("1/2/4. filha chega a END ⇒ o pai recebe SUBFLOW_ENDED automaticamente, UMA vez, com o outcome do END", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        await c.toExame();
        const [child] = await c.childrenOf();
        const rootBefore = await c.reload();

        const result = applied(
          await c.send(child.id, signals.judicial("LAUDO_JUNTADO", 8001)),
        );
        const terminal = result.transitions.at(-1)!;
        expect(terminal.toNodeKey).toBe("CONCLUIDO");
        const signalKey = `subflow-ended:${child.id}:${terminal.id}`;
        expect(result.subflowEnds).toEqual([
          {
            childInstanceId: child.id,
            parentInstanceId: c.id,
            signalKey,
            spawnRef: "subflow:EXAME:1",
            outcome: "CONCLUIDO",
            status: "APPLIED",
            transitionIds: [expect.any(Number)],
          },
        ]);

        expect(await c.reload()).toMatchObject({
          currentNodeKey: "AGUARDAR",
          lockVersion: rootBefore.lockVersion + 1,
        });
        const [row, ...more] = await c.subflowEndedRows();
        expect(more).toEqual([]);
        expect(row).toMatchObject({
          id: result.subflowEnds[0].transitionIds[0],
          signalKey,
          fromNodeKey: "EXAME",
          toNodeKey: "AGUARDAR",
          source: "SYSTEM",
        });
        expect(readTransitionMetadata(row.payload)?.signal).toEqual({
          subflowKey: "EXAME",
          spawnRef: "subflow:EXAME:1",
          outcome: "CONCLUIDO",
          childInstanceId: child.id,
        });
      });
    });

    it("3. retry da conclusão da filha não move o pai de novo", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        await c.toExame();
        const [child] = await c.childrenOf();
        const first = applied(
          await c.send(child.id, signals.judicial("LAUDO_JUNTADO", 8001)),
        );
        const rootAfter = await c.reload();

        // Mesmo sinal de novo na filha: ALREADY_APPLIED, nada é enfileirado.
        const retry = await c.send(
          child.id,
          signals.judicial("LAUDO_JUNTADO", 8001),
        );
        expect(retry.status).toBe("ALREADY_APPLIED");
        expect(await c.reload()).toEqual(rootAfter);

        // Mesma conclusão reentregue pelo mecanismo INTERNO: o pai já saiu do
        // nó SUBFLOW ⇒ NOT_ACCEPTED, nada gravado.
        const delivered = first.subflowEnds[0];
        const runtime = resolveRuntimeContext({
          now: NOW,
          handlers: c.fakes.registry,
        });
        runtime.subflowEnds.push({
          childInstanceId: child.id,
          parentInstanceId: c.id,
          subflowKey: "EXAME",
          closeReason: "CONCLUIDO",
          terminalTransitionId: first.transitions.at(-1)!.id,
          actorId: null,
        });
        expect(await drainSubflowEnds(tx, runtime)).toEqual([
          expect.objectContaining({
            signalKey: delivered.signalKey,
            status: "NOT_ACCEPTED",
            transitionIds: [],
          }),
        ]);
        expect(await c.reload()).toEqual(rootAfter);
        expect(await c.subflowEndedRows()).toHaveLength(1);
      });
    });

    it("SUBFLOW_ENDED é sinal interno: o dispatch público recusa (INTERNAL_SIGNAL_ONLY), mesmo com o pai esperando", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        await c.toExame();
        const [child] = await c.childrenOf();
        const rootBefore = await c.reload();
        const childBefore = await c.reload(child.id);

        // Conclusão fabricada no formato exato que o runtime geraria.
        const forged = subflowEndedSignal(
          {
            childInstanceId: child.id,
            parentInstanceId: c.id,
            subflowKey: "EXAME",
            closeReason: "CONCLUIDO",
            terminalTransitionId: 1,
            actorId: null,
          },
          "subflow:EXAME:1",
        );
        await expect(c.send(c.id, forged)).rejects.toMatchObject({
          code: "INTERNAL_SIGNAL_ONLY",
          status: 400,
          details: { type: "SUBFLOW_ENDED", instanceId: c.id },
        });
        expect(await c.reload()).toEqual(rootBefore);
        expect(await c.reload(child.id)).toEqual(childBefore);
        expect(await c.subflowEndedRows()).toEqual([]);

        // O caminho legítimo segue igual: a filha termina, o runtime entrega.
        const ended = applied(
          await c.send(child.id, signals.judicial("LAUDO_JUNTADO", 8006)),
        );
        expect(ended.subflowEnds).toEqual([
          expect.objectContaining({
            parentInstanceId: c.id,
            status: "APPLIED",
          }),
        ]);
        expect((await c.reload()).currentNodeKey).toBe("AGUARDAR");
      });
    });

    it("4. outcome vem do closeReason do END da filha: REFAZER reabre; END sem closeReason vai sem outcome", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        await c.toExame();
        const [first] = await c.childrenOf();

        const redo = applied(
          await c.send(first.id, signals.judicial("LAUDO_IMPUGNADO", 8002)),
        );
        expect(redo.subflowEnds).toEqual([
          expect.objectContaining({ outcome: "REFAZER", status: "APPLIED" }),
        ]);
        expect(await c.reload()).toMatchObject({
          currentNodeKey: "EXAME",
          nodeVisit: 2,
        });
        const [, second] = await c.childrenOf();
        expect(second).toMatchObject({ sequence: 2, status: "ACTIVE" });

        const dispensed = applied(
          await c.send(second.id, signals.domain("DISPENSADO", second.id)),
        );
        expect(dispensed.subflowEnds).toEqual([
          expect.objectContaining({
            spawnRef: "subflow:EXAME:2",
            outcome: null,
            status: "APPLIED",
          }),
        ]);
        expect((await c.reload()).currentNodeKey).toBe("AGUARDAR");
        const rows = await c.subflowEndedRows();
        expect(
          rows.map((r) => readTransitionMetadata(r.payload)?.signal?.outcome),
        ).toEqual(["REFAZER", undefined]);
      });
    });

    it("5. cascata neto → filho → raiz na MESMA operação", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx, {
          child: etapaJson("se-neto"),
          grandchild: COLETA_JSON,
        });
        await c.toExame();
        const [child] = await c.childrenOf();
        const [grandchild] = await c.childrenOf(child.id);
        expect(child).toMatchObject({ currentNodeKey: "COLETA" });
        expect(grandchild).toMatchObject({ currentNodeKey: "AGUARDAR_COLETA" });

        const result = applied(
          await c.send(
            grandchild.id,
            signals.domain("COLETADO", grandchild.id),
          ),
        );
        expect(
          result.subflowEnds.map((d) => [
            d.childInstanceId,
            d.parentInstanceId,
            d.outcome,
            d.status,
          ]),
        ).toEqual([
          [grandchild.id, child.id, null, "APPLIED"],
          [child.id, c.id, "CONCLUIDO", "APPLIED"],
        ]);
        expect(
          (
            await Promise.all([c.reload(grandchild.id), c.reload(child.id)])
          ).map((i) => [i.status, i.currentNodeKey]),
        ).toEqual([
          ["CLOSED", "FIM"],
          ["CLOSED", "CONCLUIDO"],
        ]);
        expect((await c.reload()).currentNodeKey).toBe("AGUARDAR");
      });
    });

    it("6. CANCEL_SUBFLOW do pai não devolve SUBFLOW_ENDED a ninguém (nem em árvore)", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx, {
          child: etapaJson("se-neto"),
          grandchild: COLETA_JSON,
        });
        await c.toExame();
        const [child] = await c.childrenOf();
        const [grandchild] = await c.childrenOf(child.id);

        const canceled = applied(
          await c.send(c.id, signals.global("CANCEL_CASE", "req-1")),
        );
        expect(canceled.subflowEnds).toEqual([]);
        expect(canceled.instance).toMatchObject({
          status: "CLOSED",
          currentNodeKey: "CANCELADO",
        });
        for (const id of [child.id, grandchild.id]) {
          expect((await c.reload(id)).status).toBe("CANCELED");
        }
        for (const id of [c.id, child.id]) {
          expect(await c.subflowEndedRows(id)).toEqual([]);
        }
      });
    });

    it("7. ledger SPAWN sem a filha ⇒ STATE_INCONSISTENT", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        await c.toExame();
        const [child] = await c.childrenOf();
        await tx.workflowEffect.update({
          where: {
            instanceId_effectKey: {
              instanceId: c.id,
              effectKey: "subflow:EXAME:1",
            },
          },
          data: { targetId: null },
        });
        await expect(
          c.send(child.id, signals.judicial("LAUDO_JUNTADO", 8003)),
        ).rejects.toMatchObject({
          code: "STATE_INCONSISTENT",
          details: { parentInstanceId: c.id, childInstanceId: child.id },
        });
      });
    });

    it("7. ledger com DOIS SPAWN apontando para a mesma filha ⇒ STATE_INCONSISTENT", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx);
        const entered = applied(await c.toExame());
        const [child] = await c.childrenOf();
        await tx.workflowEffect.create({
          data: {
            instanceId: c.id,
            transitionId: entered.transitions[0].id,
            effectKey: "subflow:FORJADO:1",
            kind: "SPAWN_SUBFLOW",
            targetType: "WORKFLOW_INSTANCE",
            targetId: child.id,
          },
        });
        await expect(
          c.send(child.id, signals.judicial("LAUDO_JUNTADO", 8004)),
        ).rejects.toMatchObject({ code: "STATE_INCONSISTENT" });
      });
    });

    it("'dispara e segue': o pai que não espera a filha não se move (NOT_ACCEPTED, nada gravado nele)", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx, { root: periciasJson("se-filho") });
        await c.send(c.id, signals.taskDone(await c.reload()));
        const [first] = await c.childrenOf();
        const rootBefore = await c.reload();

        const result = applied(
          await c.send(first.id, signals.judicial("LAUDO_JUNTADO", 8005)),
        );
        expect(result.subflowEnds).toEqual([
          expect.objectContaining({
            childInstanceId: first.id,
            spawnRef: "on:task:1:done:pericia-medica",
            outcome: "CONCLUIDO",
            status: "NOT_ACCEPTED",
            transitionIds: [],
          }),
        ]);
        expect((await c.reload(first.id)).status).toBe("CLOSED");
        expect(await c.reload()).toEqual(rootBefore);
      });
    });

    it("filha que já nasce encerrada é entregue ao fim da operação que a criou, depois dos efeitos do pai", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWith(tx, { child: instantaneoJson("CONCLUIDO") });
        const entered = applied(await c.toExame());
        const [child] = await c.childrenOf();

        expect(child).toMatchObject({
          status: "CLOSED",
          closeReason: "CONCLUIDO",
        });
        expect(entered.effects.map((e) => [e.kind, e.executed])).toEqual([
          ["CREATE_HEARING", true],
          ["SPAWN_SUBFLOW", true],
        ]);
        expect(entered.subflowEnds).toEqual([
          expect.objectContaining({
            childInstanceId: child.id,
            status: "APPLIED",
          }),
        ]);
        // O resultado traz o estado FINAL do pai (já saiu de EXAME).
        expect(entered.instance).toMatchObject({
          currentNodeKey: "AGUARDAR",
          nodeVisit: 2,
        });
        const ledger = await tx.workflowEffect.findMany({
          where: { instanceId: c.id, transitionId: entered.transitions[0].id },
        });
        expect(ledger.find((e) => e.kind === "SPAWN_SUBFLOW")?.targetId).toBe(
          child.id,
        );
        expect(entered.subflowEnds[0].transitionIds[0]).toBeGreaterThan(
          entered.transitions[0].id,
        );
      });
    });

    it("definitions que se realimentam ⇒ SUBFLOW_PROPAGATION_LIMIT (erro, nunca laço infinito)", async () => {
      await inRollback(prisma, async (tx) => {
        // Filha nasce encerrada com REFAZER; o pai reabre o subfluxo a cada
        // conclusão.
        const c = await caseWith(tx, { child: instantaneoJson("REFAZER") });
        await expect(c.toExame()).rejects.toMatchObject({
          code: "SUBFLOW_PROPAGATION_LIMIT",
          status: 422,
        });
      });
    });
  },
);
