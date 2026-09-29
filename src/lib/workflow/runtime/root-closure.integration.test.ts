/**
 * Runtime — fim do CASO raiz cancela os descendentes vivos, contra
 * PostgreSQL REAL (ver test-support.ts). "Dispara e segue" sobrevive a
 * mudanças comuns de nó, mas não ao END da raiz. Cancelamento não é
 * conclusão: nenhum SUBFLOW_ENDED nasce dele. O rollback (falha no meio da
 * cascata) precisa de commit real e fica em transactions.integration.test.ts.
 */
import type { WorkflowInstance } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { CANCELED_BY_PARENT } from "./subflow";
import {
  COLETA_JSON,
  DB_TEST_OPTIONS,
  NOW,
  TAREFA_JSON,
  createTestPrisma,
  etapaJson,
  exameJson,
  inRollback,
  isLocalDb,
  periciasJson,
  signals,
  subflowCase,
} from "./test-support";
import type { DispatchResult, Tx } from "./types";

type Json = Record<string, unknown>;
type Applied = Extract<DispatchResult, { status: "APPLIED" }>;
function applied(result: DispatchResult): Applied {
  expect(result.status).toBe("APPLIED");
  return result as Applied;
}

describe.skipIf(!isLocalDb)(
  "runtime — END da raiz cancela descendentes vivos (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Raiz `periciasJson`: ao concluir a tarefa PEDIR dispara DOIS filhos
     * "dispara e segue" (`child`), e fica em AGUARDAR. */
    async function caseWithChildren(
      tx: Tx,
      opts: { child: Json; grandchild?: Json },
    ) {
      const c = await subflowCase(tx, {
        prefix: "rc",
        root: periciasJson("rc-filho"),
        ...opts,
      });
      await c.send(c.id, signals.taskDone(await c.reload()));
      const children = await c.childrenOf();
      expect(children).toHaveLength(2);
      const closeRoot = async () =>
        applied(await c.send(c.id, signals.domain("ENCERRAR", 1)));
      return { ...c, children, closeRoot };
    }

    const expectCanceledByRoot = (
      after: WorkflowInstance,
      before: WorkflowInstance,
      rootId: number,
    ) => {
      expect(after).toMatchObject({
        status: "CANCELED",
        closeReason: CANCELED_BY_PARENT,
        closedAt: NOW,
        // O nó não muda: cancelamento não é transição.
        currentNodeKey: before.currentNodeKey,
        lockVersion: before.lockVersion + 1,
      });
      expect(after.closeNote).toBe(
        `Cancelado: o caso raiz #${rootId} foi encerrado (CONCLUIDO).`,
      );
    };

    it("11/15/16/18/20. 'dispara e segue' sobrevive à mudança de nó e é cancelado no END da raiz, sem SUBFLOW_ENDED", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWithChildren(tx, { child: exameJson() });

        // 16. Mudança comum de nó: nada é cancelado.
        await c.send(c.id, signals.domain("REVISAR", 1));
        const before = await c.childrenOf();
        expect(before.map((child) => child.status)).toEqual([
          "ACTIVE",
          "ACTIVE",
        ]);

        const closed = await c.closeRoot();
        expect(closed.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "CONCLUIDO",
        });
        const after = await c.childrenOf();
        after.forEach((child, index) =>
          expectCanceledByRoot(child, before[index], c.id),
        );

        // 18. Cancelamento não é conclusão: nada volta ao pai.
        expect(closed.subflowEnds).toEqual([]);
        expect(await c.subflowEndedRows()).toEqual([]);
        for (const child of after) {
          // Só o START: cancelar não grava transição no filho.
          expect(
            await tx.workflowTransition.count({
              where: { instanceId: child.id },
            }),
          ).toBe(1);
        }
      });
    });

    it("12. filho PAUSED também é cancelado", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWithChildren(tx, { child: TAREFA_JSON });
        const [first] = c.children;
        applied(await c.send(first.id, signals.global("SUSPEND", "f1")));
        const before = await c.childrenOf();
        expect(before.map((child) => child.status)).toEqual([
          "PAUSED",
          "ACTIVE",
        ]);

        await c.closeRoot();
        const after = await c.childrenOf();
        after.forEach((child, index) =>
          expectCanceledByRoot(child, before[index], c.id),
        );
      });
    });

    it("13. filho já encerrado normalmente fica intacto", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWithChildren(tx, { child: exameJson() });
        const [first, second] = c.children;
        await c.send(first.id, signals.judicial("LAUDO_JUNTADO", 7101));
        const firstClosed = await c.reload(first.id);
        expect(firstClosed).toMatchObject({
          status: "CLOSED",
          closeReason: "CONCLUIDO",
        });

        await c.closeRoot();
        expect(await c.reload(first.id)).toEqual(firstClosed);
        expectCanceledByRoot(await c.reload(second.id), second, c.id);
      });
    });

    it("14. netos vivos também são cancelados — inclusive sob filho que já terminou (nenhum órfão)", async () => {
      await inRollback(prisma, async (tx) => {
        // Filho EXAME dispara ("dispara e segue") um neto COLETA ao começar.
        const c = await caseWithChildren(tx, {
          child: exameJson("rc-neto"),
          grandchild: COLETA_JSON,
        });
        const [first, second] = c.children;
        const [grandchildOfFirst] = await c.childrenOf(first.id);
        const [grandchildOfSecond] = await c.childrenOf(second.id);

        // O 1º filho termina; o neto dele continua vivo.
        await c.send(first.id, signals.judicial("LAUDO_JUNTADO", 7102));
        const firstClosed = await c.reload(first.id);
        expect(firstClosed.status).toBe("CLOSED");
        expect((await c.reload(grandchildOfFirst.id)).status).toBe("ACTIVE");

        await c.closeRoot();
        expect(await c.reload(first.id)).toEqual(firstClosed);
        expectCanceledByRoot(await c.reload(second.id), second, c.id);
        expectCanceledByRoot(
          await c.reload(grandchildOfFirst.id),
          grandchildOfFirst,
          c.id,
        );
        expectCanceledByRoot(
          await c.reload(grandchildOfSecond.id),
          grandchildOfSecond,
          c.id,
        );
      });
    });

    it("14. subfluxo aguardando neto: filho e neto cancelados juntos", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await caseWithChildren(tx, {
          child: etapaJson("rc-neto"),
          grandchild: COLETA_JSON,
        });
        const grandchildren = (
          await Promise.all(c.children.map((child) => c.childrenOf(child.id)))
        ).flat();
        expect(grandchildren).toHaveLength(2);

        await c.closeRoot();
        for (const instance of [...c.children, ...grandchildren]) {
          expectCanceledByRoot(await c.reload(instance.id), instance, c.id);
        }
      });
    });

    it("17. CANCEL_SUBFLOW existente continua valendo; a cascata não mexe no que ele já cancelou", async () => {
      await inRollback(prisma, async (tx) => {
        // Raiz da fixture 2A: nó SUBFLOW EXAME aguarda o filho.
        const c = await subflowCase(tx, { prefix: "rc" });
        await c.toExame();
        const [child] = await c.childrenOf();

        const canceled = applied(
          await c.send(c.id, signals.global("CANCEL_CASE", "req-1")),
        );
        expect(canceled.effects.map((e) => e.kind)).toEqual(["CANCEL_SUBFLOW"]);
        const after = await c.reload(child.id);
        expect(after).toMatchObject({
          status: "CANCELED",
          closeReason: CANCELED_BY_PARENT,
          // Incrementado UMA vez (pelo CANCEL_SUBFLOW), não duas.
          lockVersion: child.lockVersion + 1,
        });
        expect(after.closeNote).toContain("abandonou");
      });
    });
  },
);
