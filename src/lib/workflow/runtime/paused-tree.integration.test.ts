/**
 * Runtime 2B — PAUSED congela a árvore inteira, contra PostgreSQL REAL (ver
 * test-support.ts). Uma instância está EFETIVAMENTE suspensa se ela ou
 * qualquer ancestral está PAUSED; o status físico das filhas não muda. A
 * corrida SUSPEND da raiz × dispatch na filha (trava dos ancestrais) fica em
 * transactions.integration.test.ts.
 */
import { afterAll, describe, expect, it } from "vitest";
import { ingestJudicialEvent } from "./judicial-events";
import {
  COLETA_JSON,
  DB_TEST_OPTIONS,
  NOW,
  TAREFA_JSON,
  createTestPrisma,
  etapaJson,
  inRollback,
  isLocalDb,
  signals,
  subflowCase,
} from "./test-support";
import type { DispatchResult } from "./types";

const pausedBy = (instanceId: number, pausedAncestorId: number) => ({
  code: "INSTANCE_PAUSED",
  status: 409,
  details: { instanceId, pausedAncestorId },
});

const expectApplied = (result: DispatchResult) =>
  expect(result.status).toBe("APPLIED");

describe.skipIf(!isLocalDb)(
  "runtime — PAUSED congela a árvore do caso (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    it("1/6. raiz PAUSED + filha ACTIVE: TASK_COMPLETED na filha é bloqueado e o status físico dela não muda", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await subflowCase(tx, { prefix: "pz", child: TAREFA_JSON });
        await c.toExame();
        const [child] = await c.childrenOf();
        const childBefore = await c.reload(child.id);

        expectApplied(await c.send(c.id, signals.global("SUSPEND", "s1")));
        expect((await c.reload()).status).toBe("PAUSED");
        // A suspensão é do caso: a filha continua ACTIVE fisicamente.
        expect(await c.reload(child.id)).toEqual(childBefore);

        await expect(
          c.send(child.id, signals.taskDone(childBefore)),
        ).rejects.toMatchObject(pausedBy(child.id, c.id));
        // Nem o lifecycle próprio da filha anda com o caso suspenso.
        await expect(
          c.send(child.id, signals.global("SUSPEND", "f1")),
        ).rejects.toMatchObject(pausedBy(child.id, c.id));
        expect(await c.reload(child.id)).toEqual(childBefore);
        expect(
          c.fakes.calls.filter((call) => call.instanceId === child.id),
        ).toEqual([
          expect.objectContaining({ kind: "CREATE_TASK" }), // só a do START
        ]);
      });
    });

    it("2. raiz PAUSED + filha ACTIVE: JudicialEvent que a filha aceitaria ⇒ NEEDS_REVIEW (PAUSED), sem desvio", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await subflowCase(tx, { prefix: "pj" }); // filho: exame
        await c.toExame();
        const [child] = await c.childrenOf();
        await c.send(c.id, signals.global("SUSPEND", "s1"));
        const [rootBefore, childBefore] = [
          await c.reload(),
          await c.reload(child.id),
        ];

        const result = await ingestJudicialEvent(
          tx,
          {
            processId: c.parties.process.id,
            type: "LAUDO_JUNTADO",
            source: "API",
            provider: "DJEN",
            externalId: "laudo-pausado",
            dedupeKey: "djen:laudo-pausado",
            occurredAt: NOW,
          },
          { now: NOW, handlers: c.fakes.registry },
        );
        expect(result).toMatchObject({
          outcome: "NEEDS_REVIEW",
          dispatch: null,
          event: {
            status: "NEEDS_REVIEW",
            appliedInstanceId: null,
            reviewNote: `PAUSED: subfluxo #${child.id} está suspenso (caso #${c.id} suspenso) e aceitaria LAUDO_JUNTADO.`,
          },
        });
        expect(result.evaluations).toEqual([
          expect.objectContaining({
            instanceId: child.id,
            status: "ACTIVE",
            pausedAncestorId: c.id,
            pausedMatch: true,
            evaluation: expect.objectContaining({
              accepted: false,
              code: "INSTANCE_PAUSED",
            }),
          }),
          expect.objectContaining({ instanceId: c.id, role: "ROOT" }),
        ]);
        expect(await c.reload()).toEqual(rootBefore);
        expect(await c.reload(child.id)).toEqual(childBefore);
      });
    });

    it("3. raiz volta a ACTIVE ⇒ a filha aceita sinais de novo, de onde estava", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await subflowCase(tx, { prefix: "pz", child: TAREFA_JSON });
        await c.toExame();
        const [child] = await c.childrenOf();
        await c.send(c.id, signals.global("SUSPEND", "s1"));
        await expect(
          c.send(child.id, signals.taskDone(child)),
        ).rejects.toMatchObject({ code: "INSTANCE_PAUSED" });

        expectApplied(await c.send(c.id, signals.global("RESUME", "r1")));
        const result = await c.send(child.id, signals.taskDone(child));
        expectApplied(result);
        expect(await c.reload(child.id)).toMatchObject({
          status: "CLOSED",
          currentNodeKey: "FIM",
        });
        // …e a conclusão chega ao pai normalmente.
        expect((await c.reload()).currentNodeKey).toBe("AGUARDAR");
      });
    });

    it("4. filha PAUSED com a raiz ACTIVE continua bloqueada — e o RESUME da raiz não a retoma", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await subflowCase(tx, { prefix: "pz", child: TAREFA_JSON });
        await c.toExame();
        const [child] = await c.childrenOf();

        expectApplied(await c.send(child.id, signals.global("SUSPEND", "f1")));
        expect((await c.reload()).status).toBe("ACTIVE");
        await expect(
          c.send(child.id, signals.taskDone(child)),
        ).rejects.toMatchObject({ code: "INSTANCE_PAUSED" });

        // Suspender e retomar o CASO não mexe na suspensão própria da filha.
        await c.send(c.id, signals.global("SUSPEND", "s1"));
        await c.send(c.id, signals.global("RESUME", "r1"));
        expect((await c.reload(child.id)).status).toBe("PAUSED");
        await expect(
          c.send(child.id, signals.taskDone(child)),
        ).rejects.toMatchObject({ code: "INSTANCE_PAUSED" });
      });
    });

    it("5. neto com QUALQUER ancestral PAUSED também bloqueia (raiz ou filho)", async () => {
      await inRollback(prisma, async (tx) => {
        const c = await subflowCase(tx, {
          prefix: "pn",
          child: etapaJson("pn-neto"),
          grandchild: COLETA_JSON,
        });
        await c.toExame();
        const [child] = await c.childrenOf();
        const [grandchild] = await c.childrenOf(child.id);
        const coletado = signals.domain("COLETADO", grandchild.id);

        await c.send(c.id, signals.global("SUSPEND", "s1")); // raiz
        await expect(c.send(grandchild.id, coletado)).rejects.toMatchObject(
          pausedBy(grandchild.id, c.id),
        );
        await c.send(c.id, signals.global("RESUME", "r1"));

        await c.send(child.id, signals.global("SUSPEND", "f1")); // filho
        await expect(c.send(grandchild.id, coletado)).rejects.toMatchObject(
          pausedBy(grandchild.id, child.id),
        );
        // 6: nenhum status físico abaixo do ancestral suspenso mudou.
        expect((await c.reload(grandchild.id)).status).toBe("ACTIVE");

        await c.send(child.id, signals.global("RESUME", "f2"));
        const result = await c.send(grandchild.id, coletado);
        expectApplied(result);
        expect((await c.reload()).currentNodeKey).toBe("AGUARDAR");
      });
    });
  },
);
