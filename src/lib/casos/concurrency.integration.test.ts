/**
 * Camada de casos com COMMIT REAL (Rodada 4A): rollback da conclusão quando
 * o dispatch falha, corrida de responsáveis, ordem de travas conclusão ×
 * ação global, e as rotinas legadas de Users (que usam o prisma global).
 *
 * Cada teste cria um escritório próprio e o apaga no fim (purgeOffice). O
 * bundle publicado (keys únicas desta execução) fica no banco descartável —
 * PUBLISHED é imutável por design.
 *
 * Concorrência determinística: uma transação SEGURA a linha disputada; as
 * operações são disparadas em ordem conhecida e só se libera a trava depois
 * de confirmar (pg_blocking_pids) que cada uma está parada no ponto
 * esperado — nunca "rodou uma vez e não falhou".
 */
import type { PrismaClient } from "@prisma/client";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createLegalAction } from "@/lib/acoes/repository";
import { deleteUser, transferResponsibilities } from "@/lib/users/repository";
import { assignCaseRole } from "./assignments";
import { completeWorkflowTask } from "./complete-task";
import {
  DB_TEST_OPTIONS,
  NOW,
  createOffice,
  createTestPrisma,
  globalAction,
  isLocalDb,
  openAtDocumentos,
  publishCaseBundle,
  purgeOffice,
  tasksOf,
  type Office,
} from "./test-support";
import type { Tx } from "@/lib/workflow/runtime";

// Rotinas legadas (Ações/Users/Lembretes) usam o `prisma` GLOBAL: aqui ele
// aponta para o MESMO banco descartável dos testes — nunca para o DATABASE_URL
// do .env (karine_dev). Sem WORKFLOW_DB_TEST_URL, uma porta sem servidor.
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.WORKFLOW_DB_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

class Release extends Error {}

/** Transação que trava a instância (FOR NO KEY UPDATE) e fica ABERTA até
 * `release()`; `pid` = backend dela. */
async function holdInstanceLock(prisma: PrismaClient, instanceId: number) {
  let ready!: (pid: number) => void;
  let release!: () => void;
  const isReady = new Promise<number>((resolve) => (ready = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  const done = prisma
    .$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT "id" FROM "WorkflowInstance" WHERE "id" = ${instanceId}
          FOR NO KEY UPDATE`;
        const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
          SELECT pg_backend_pid() AS pid`;
        ready(pid);
        await released;
        throw new Release();
      },
      { timeout: 60_000, maxWait: 20_000 },
    )
    .catch((error: unknown) => {
      if (!(error instanceof Release)) throw error;
    });
  const pid = await Promise.race([
    isReady,
    done.then((): never => {
      throw new Error("transação de bloqueio terminou antes da hora");
    }),
  ]);
  return {
    pid,
    release: async () => {
      release();
      await done;
    },
  };
}

/** Espera `count` sessões paradas (em `fragment`) atrás de `blocker` —
 * direto ou na fila de tuple lock de quem espera por ele. */
async function waitForWaiters(
  prisma: PrismaClient,
  blocker: number,
  fragment: string,
  count: number,
) {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_stat_activity a
      WHERE a.datname = current_database()
        AND a.query LIKE ${`%${fragment}%`}
        AND (
          ${blocker}::int = ANY(pg_blocking_pids(a.pid))
          OR EXISTS (
            SELECT 1 FROM unnest(pg_blocking_pids(a.pid)) AS b(pid)
            WHERE ${blocker}::int = ANY(pg_blocking_pids(b.pid))
          )
        )`;
    if (n >= count) return;
    if (Date.now() > deadline) {
      throw new Error(`esperava ${count} sessões em "${fragment}"; há ${n}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** A linha da LegalAction está LIVRE agora? (NOWAIT falha se alguém a trava) */
async function actionIsUnlocked(prisma: PrismaClient, actionId: number) {
  try {
    await prisma.$transaction(async (tx: Tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "LegalAction" WHERE "id" = ${actionId}
        FOR NO KEY UPDATE NOWAIT`;
    });
    return true;
  } catch {
    return false;
  }
}

const settle = <T>(promise: Promise<T>) =>
  promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

const LOCK_INSTANCE_SQL = `"WorkflowInstance" WHERE "id" =`;
const CAS_SQL = `UPDATE "public"."WorkflowInstance"`;

describe.skipIf(!isLocalDb)(
  "casos — COMMIT real: rollback, concorrência e rotinas de Users (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    let bundle: Awaited<ReturnType<typeof publishCaseBundle>>;
    const offices: Office[] = [];

    beforeAll(async () => {
      bundle = await publishCaseBundle(prisma);
    });
    afterEach(async () => {
      for (const office of offices.splice(0)) await purgeOffice(prisma, office);
    });
    afterAll(() => prisma.$disconnect());

    async function committedAtDocumentos(withExecutor = true) {
      const office = await createOffice(prisma);
      offices.push(office);
      return openAtDocumentos(prisma, {
        bundle,
        office,
        assignments: withExecutor
          ? (o) => ({
              titular: { userId: o.titular.id },
              executor: { userId: o.executor.id },
            })
          : undefined,
      });
    }

    it("24. falha no dispatch (CREATE_TASK da CONTRATACAO) ⇒ rollback de TUDO: a ação volta ao estado anterior", async () => {
      const s = await committedAtDocumentos();
      const before = await prisma.workflowInstance.findUniqueOrThrow({
        where: { id: s.instance.id },
      });
      const failing = prisma.$extends({
        query: {
          legalAction: {
            async create({ args, query }) {
              if (args.data.title === "Contratação") {
                throw new Error(
                  "falha proposital no CREATE_TASK da CONTRATACAO",
                );
              }
              return query(args);
            },
          },
        },
      }) as unknown as PrismaClient;

      await expect(
        completeWorkflowTask(failing, {
          actionId: s.task.id,
          actorId: s.office.titular.id,
        }),
      ).rejects.toThrow(/falha proposital/);

      const tasks = await tasksOf(prisma, s.instance.id);
      expect(tasks.map((t) => [t.title, t.stage.key])).toEqual([
        ["Documentos iniciais", "NOVA"],
      ]);
      expect(
        await prisma.workflowInstance.findUniqueOrThrow({
          where: { id: s.instance.id },
        }),
      ).toMatchObject({
        currentNodeKey: "DOCUMENTOS_INICIAIS",
        lockVersion: before.lockVersion,
      });
      expect(
        await prisma.workflowTransition.count({
          where: { instanceId: s.instance.id, signalType: "TASK_COMPLETED" },
        }),
      ).toBe(0);
      expect(
        await prisma.legalActionStageHistory.count({
          where: { actionId: s.task.id },
        }),
      ).toBe(1);

      // O mesmo pedido, sem a falha, conclui normalmente.
      const ok = await completeWorkflowTask(prisma, {
        actionId: s.task.id,
        actorId: s.office.titular.id,
      });
      expect(ok.status).toBe("COMPLETED");
    });

    it("38. duas atribuições concorrentes do EXECUTOR vazio ⇒ uma vence, a outra CASE_ROLE_CONFLICT; um único ativo", async () => {
      const s = await committedAtDocumentos(false);
      const hold = await holdInstanceLock(prisma, s.instance.id);
      const assign = (userId: number) =>
        settle(
          assignCaseRole(prisma, {
            tenantId: s.office.tenantId,
            instanceId: s.instance.id,
            role: "EXECUTOR",
            person: { userId },
            actorId: s.office.titular.id,
            now: NOW,
          }),
        );
      const first = assign(s.office.executor.id);
      await waitForWaiters(prisma, hold.pid, LOCK_INSTANCE_SQL, 1);
      const second = assign(s.office.other.id);
      await waitForWaiters(prisma, hold.pid, LOCK_INSTANCE_SQL, 2);
      await hold.release();
      const [a, b] = await Promise.all([first, second]);

      expect(a.ok).toBe(true);
      expect(!b.ok && b.error).toMatchObject({
        code: "CASE_ROLE_CONFLICT",
        status: 409,
      });
      const active = await prisma.caseAssignment.findMany({
        where: {
          workflowInstanceId: s.instance.id,
          role: "EXECUTOR",
          endedAt: null,
        },
      });
      expect(active.map((row) => row.userId)).toEqual([s.office.executor.id]);
    });

    it("37/42. ORDEM DE TRAVA — conclusão chega primeiro: espera a INSTÂNCIA sem travar a ação; a global perde por STALE_STATE; sem deadlock", async () => {
      const s = await committedAtDocumentos();
      const hold = await holdInstanceLock(prisma, s.instance.id);

      const completion = settle(
        completeWorkflowTask(prisma, {
          actionId: s.task.id,
          actorId: s.office.titular.id,
        }),
      );
      await waitForWaiters(prisma, hold.pid, LOCK_INSTANCE_SQL, 1);
      // Prova da ordem: parada na instância, a conclusão ainda NÃO travou a ação.
      expect(await actionIsUnlocked(prisma, s.task.id)).toBe(true);

      const encerrar = settle(
        globalAction(prisma, s.office, s.instance.id, "ENCERRAR_OUTRO"),
      );
      await waitForWaiters(prisma, hold.pid, CAS_SQL, 1);
      expect(await actionIsUnlocked(prisma, s.task.id)).toBe(true);
      await hold.release();
      const [done, global] = await Promise.all([completion, encerrar]);

      expect(done.ok && done.value.status).toBe("COMPLETED");
      expect(!global.ok && global.error).toMatchObject({
        code: "STALE_STATE",
        status: 409,
      });
      const tasks = await tasksOf(prisma, s.instance.id);
      expect(tasks.map((t) => [t.title, t.stage.key])).toEqual([
        ["Documentos iniciais", "CONCLUIDA"],
        ["Contratação", "NOVA"],
      ]);
      expect(
        await prisma.workflowInstance.findUniqueOrThrow({
          where: { id: s.instance.id },
        }),
      ).toMatchObject({ status: "ACTIVE", currentNodeKey: "CONTRATACAO" });
    });

    it("37/42. ORDEM DE TRAVA — ação global chega primeiro: a conclusão espera a instância (ação livre), a global cancela a tarefa, a conclusão recebe WORKFLOW_TASK_NOT_ACTIVE; sem deadlock", async () => {
      const s = await committedAtDocumentos();
      const hold = await holdInstanceLock(prisma, s.instance.id);

      const encerrar = settle(
        globalAction(prisma, s.office, s.instance.id, "ENCERRAR_OUTRO"),
      );
      await waitForWaiters(prisma, hold.pid, CAS_SQL, 1);
      const completion = settle(
        completeWorkflowTask(prisma, {
          actionId: s.task.id,
          actorId: s.office.titular.id,
        }),
      );
      await waitForWaiters(prisma, hold.pid, LOCK_INSTANCE_SQL, 1);
      // Se a conclusão travasse a ação antes da instância, o COMPLETE_TASK da
      // global esperaria por ela e ela pela global: deadlock.
      expect(await actionIsUnlocked(prisma, s.task.id)).toBe(true);
      await hold.release();
      const [global, done] = await Promise.all([encerrar, completion]);

      expect(global.ok && global.value.instance).toMatchObject({
        status: "CLOSED",
        closeReason: "OUTRO",
      });
      expect(!done.ok && done.error).toMatchObject({
        code: "WORKFLOW_TASK_NOT_ACTIVE",
      });
      const tasks = await tasksOf(prisma, s.instance.id);
      expect(tasks.map((t) => [t.title, t.stage.key])).toEqual([
        ["Documentos iniciais", "CANCELADA"],
      ]);
    });

    it("39. transferResponsibilities move só a ação AVULSA; tarefa do workflow e CaseAssignment ficam", async () => {
      const s = await committedAtDocumentos();
      expect(s.task.responsibleId).toBe(s.office.executor.id);
      const avulsa = await createLegalAction(
        {
          title: "Retorno ao cliente",
          actionType: "Atendimento",
          clientId: s.office.client.id,
          responsibleId: s.office.executor.id,
          priority: "normal",
          checklist: [],
          documentIds: [],
        },
        s.office.titular.id,
      );

      const result = await transferResponsibilities(
        s.office.executor.id,
        s.office.other.id,
        ["actions"],
        s.office.titular.id,
      );

      expect(result).toEqual({ actions: 1 });
      expect(
        (
          await prisma.legalAction.findUniqueOrThrow({
            where: { id: avulsa.id },
          })
        ).responsibleId,
      ).toBe(s.office.other.id);
      expect(
        (
          await prisma.legalAction.findUniqueOrThrow({
            where: { id: s.task.id },
          })
        ).responsibleId,
      ).toBe(s.office.executor.id);
      expect(
        await prisma.caseAssignment.findFirst({
          where: {
            workflowInstanceId: s.instance.id,
            role: "EXECUTOR",
            endedAt: null,
          },
        }),
      ).toMatchObject({ userId: s.office.executor.id });
    });

    it("40. deleteUser de quem tem CaseAssignment ⇒ erro de domínio claro (409), usuário e histórico intactos", async () => {
      const s = await committedAtDocumentos();
      const error = await deleteUser(
        s.office.executor.id,
        s.office.titular.id,
      ).catch((e: unknown) => e);
      expect(error).toMatchObject({
        status: 409,
        message: expect.stringMatching(/Desative o usuário/),
      });
      expect(
        await prisma.user.findUnique({ where: { id: s.office.executor.id } }),
      ).not.toBeNull();
      expect(
        await prisma.caseAssignment.count({
          where: { userId: s.office.executor.id },
        }),
      ).toBe(1);
    });
  },
);
