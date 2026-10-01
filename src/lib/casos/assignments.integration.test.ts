/**
 * Troca de responsáveis do caso contra PostgreSQL REAL (Rodada 4A):
 * histórico preservado, reatribuição só da atribuição automática,
 * delegação manual preservada, regras de TITULAR. Tudo em `inRollback`; a
 * corrida entre duas trocas fica em concurrency.integration.test.ts.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { updateLegalAction } from "@/lib/acoes/repository";
import {
  assignCaseRole,
  endCaseAssignment,
  replaceCaseRole,
} from "./assignments";
import {
  DB_TEST_OPTIONS,
  NOW,
  createTestPrisma,
  inRollback,
  isLocalDb,
  openAtDocumentos,
  tasksOf,
  type Db,
} from "./test-support";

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

const rowsOf = (db: Db, instanceId: number, role: string) =>
  db.caseAssignment.findMany({
    where: { workflowInstanceId: instanceId, role },
    orderBy: { id: "asc" },
  });

describe.skipIf(!isLocalDb)(
  "casos — responsáveis: troca, histórico e tarefas abertas (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    it("35/36. replace EXECUTOR: vínculo antigo encerrado (histórico), novo ativo, tarefa automática reatribuída, AuditLog", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx, {
          assignments: (o) => ({
            titular: { userId: o.titular.id },
            executor: { userId: o.executor.id },
          }),
        });
        expect(s.task.responsibleId).toBe(s.office.executor.id);
        const [old] = await rowsOf(tx, s.instance.id, "EXECUTOR");

        const result = await replaceCaseRole(tx, {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          role: "EXECUTOR",
          person: { userId: s.office.other.id },
          actorId: s.office.titular.id,
          reason: "redistribuição",
          expectedAssignmentId: old.id,
          now: NOW,
        });

        const rows = await rowsOf(tx, s.instance.id, "EXECUTOR");
        expect(rows).toEqual([
          expect.objectContaining({
            id: old.id,
            userId: s.office.executor.id,
            endedAt: NOW,
            activeSlot: null,
          }),
          expect.objectContaining({
            userId: s.office.other.id,
            endedAt: null,
            activeSlot: `${s.instance.id}:EXECUTOR`,
            reason: "redistribuição",
            createdById: s.office.titular.id,
          }),
        ]);
        expect(result.reassigned).toEqual([
          {
            actionId: s.task.id,
            from: s.office.executor.id,
            to: s.office.other.id,
          },
        ]);
        expect((await tasksOf(tx, s.instance.id))[0].responsibleId).toBe(
          s.office.other.id,
        );
        expect(
          await tx.auditLog.findFirst({
            where: { action: "CASE_REASSIGN", entityId: String(s.instance.id) },
          }),
        ).toMatchObject({
          actorId: s.office.titular.id,
          changes: expect.objectContaining({
            role: "EXECUTOR",
            from: { userId: s.office.executor.id },
            to: { userId: s.office.other.id },
          }),
        });
      });
    });

    it("37. tarefa delegada manualmente no Kanban NÃO muda na troca do papel", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx, {
          assignments: (o) => ({
            titular: { userId: o.titular.id },
            executor: { userId: o.executor.id },
          }),
        });
        await updateLegalAction(
          s.task.id,
          { responsibleId: s.office.processual.id },
          s.office.titular.id,
          tx,
        );

        const result = await replaceCaseRole(tx, {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          role: "EXECUTOR",
          person: { userId: s.office.other.id },
          actorId: s.office.titular.id,
        });

        expect(result.reassigned).toEqual([]);
        expect((await tasksOf(tx, s.instance.id))[0].responsibleId).toBe(
          s.office.processual.id,
        );
      });
    });

    it("tarefa que caíra no TITULAR (sem EXECUTOR) vai para o EXECUTOR atribuído depois; encerrar o EXECUTOR a devolve ao TITULAR", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        expect(s.task.responsibleId).toBe(s.office.titular.id);

        await assignCaseRole(tx, {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          role: "EXECUTOR",
          person: { userId: s.office.executor.id },
          actorId: s.office.titular.id,
          expectedAssignmentId: null,
        });
        expect((await tasksOf(tx, s.instance.id))[0].responsibleId).toBe(
          s.office.executor.id,
        );

        const ended = await endCaseAssignment(tx, {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          role: "EXECUTOR",
          actorId: s.office.titular.id,
        });
        expect(ended.created).toBeNull();
        expect(ended.ended).toMatchObject({
          endedAt: expect.any(Date),
          activeSlot: null,
        });
        expect((await tasksOf(tx, s.instance.id))[0].responsibleId).toBe(
          s.office.titular.id,
        );
      });
    });

    it("replace TITULAR: tarefas do papel e as que caíram nele seguem o novo TITULAR", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx, {
          assignments: (o) => ({
            titular: { userId: o.titular.id },
            executor: { lawyerId: o.lawyer.id }, // externo ⇒ tarefa com o TITULAR
          }),
        });
        expect(s.task.responsibleId).toBe(s.office.titular.id);

        await replaceCaseRole(tx, {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          role: "TITULAR",
          person: { userId: s.office.other.id },
          actorId: s.office.titular.id,
        });
        expect((await tasksOf(tx, s.instance.id))[0].responsibleId).toBe(
          s.office.other.id,
        );
      });
    });

    it("regras: TITULAR não se encerra nem vira externo; papel ocupado não aceita assign; vínculo esperado divergente ⇒ CASE_ROLE_CONFLICT", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx, {
          assignments: (o) => ({
            titular: { userId: o.titular.id },
            executor: { userId: o.executor.id },
          }),
        });
        const base = {
          tenantId: s.office.tenantId,
          instanceId: s.instance.id,
          actorId: s.office.titular.id,
        };
        await expect(
          endCaseAssignment(tx, { ...base, role: "TITULAR" }),
        ).rejects.toMatchObject({ code: "CASE_ASSIGNMENT_INVALID" });
        await expect(
          replaceCaseRole(tx, {
            ...base,
            role: "TITULAR",
            person: { lawyerId: s.office.lawyer.id },
          }),
        ).rejects.toMatchObject({ code: "CASE_ASSIGNMENT_INVALID" });
        await expect(
          replaceCaseRole(tx, {
            ...base,
            role: "TITULAR",
            person: { userId: s.office.inactive.id },
          }),
        ).rejects.toMatchObject({ code: "CASE_ASSIGNMENT_INVALID" });
        await expect(
          assignCaseRole(tx, {
            ...base,
            role: "EXECUTOR",
            person: { userId: s.office.other.id },
          }),
        ).rejects.toMatchObject({ code: "CASE_ROLE_CONFLICT", status: 409 });
        await expect(
          replaceCaseRole(tx, {
            ...base,
            role: "EXECUTOR",
            person: { userId: s.office.other.id },
            expectedAssignmentId: 999_999_999,
          }),
        ).rejects.toMatchObject({ code: "CASE_ROLE_CONFLICT" });
        // Nada mudou: TITULAR e EXECUTOR originais seguem ativos.
        expect(
          (
            await tx.caseAssignment.findMany({
              where: { workflowInstanceId: s.instance.id, endedAt: null },
              orderBy: { id: "asc" },
            })
          ).map((row) => [row.role, row.userId]),
        ).toEqual([
          ["TITULAR", s.office.titular.id],
          ["EXECUTOR", s.office.executor.id],
        ]);
      });
    });

    it("caso encerrado não troca responsáveis; caso de outro escritório responde como inexistente", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const { globalAction, createOffice } = await import("./test-support");
        const stranger = await createOffice(tx);
        await expect(
          assignCaseRole(tx, {
            tenantId: stranger.tenantId,
            instanceId: s.instance.id,
            role: "EXECUTOR",
            person: { userId: stranger.executor.id },
            actorId: stranger.titular.id,
          }),
        ).rejects.toMatchObject({ code: "INSTANCE_NOT_FOUND" });

        await globalAction(tx, s.office, s.instance.id, "ENCERRAR_OUTRO");
        await expect(
          assignCaseRole(tx, {
            tenantId: s.office.tenantId,
            instanceId: s.instance.id,
            role: "EXECUTOR",
            person: { userId: s.office.executor.id },
            actorId: s.office.titular.id,
          }),
        ).rejects.toMatchObject({ code: "CASE_ASSIGNMENT_INVALID" });
      });
    });
  },
);
