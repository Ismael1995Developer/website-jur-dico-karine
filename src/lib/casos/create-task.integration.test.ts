/**
 * CREATE_TASK real contra PostgreSQL (Rodada 4A): decisão SEGUIR na análise
 * ⇒ DOCUMENTOS_INICIAIS ⇒ LegalAction real do caso, com responsável
 * resolvido pelo papel do nó (EXECUTOR) e ledger apontando para ela. Tudo em
 * `inRollback`.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import type { CaseAssignmentsInput } from "./assignments";
import {
  DB_TEST_OPTIONS,
  createOffice,
  createTestPrisma,
  inRollback,
  isLocalDb,
  openCase,
  publishCaseBundle,
  seguir,
  taskRefOf,
  tasksOf,
  type Db,
  type Office,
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

describe.skipIf(!isLocalDb)(
  "casos — CREATE_TASK vira LegalAction real (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    /** Caso aberto e respondido SEGUIR: está em DOCUMENTOS_INICIAIS. */
    async function atDocumentos(
      tx: Db,
      assignments?: (office: Office) => CaseAssignmentsInput,
    ) {
      const bundle = await publishCaseBundle(tx);
      const office = await createOffice(tx);
      const opened = await openCase(tx, office, {
        definitionKey: bundle.rootKey,
        assignments: assignments?.(office),
      });
      const dispatch = await seguir(tx, office, opened.instance);
      return { bundle, office, opened, dispatch, instance: dispatch.instance };
    }

    it("12/13/15. SEGUIR cria EXATAMENTE uma LegalAction: NOVA, do caso, actionType = nome da definition, sem processo", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await atDocumentos(tx, (o) => ({
          titular: { userId: o.titular.id },
          executor: { userId: o.executor.id },
        }));

        expect(s.instance).toMatchObject({
          currentNodeKey: "DOCUMENTOS_INICIAIS",
          boardColumn: "CONTRATACAO",
        });
        const tasks = await tasksOf(tx, s.instance.id);
        expect(tasks).toHaveLength(1);
        expect(tasks[0]).toMatchObject({
          title: "Documentos iniciais",
          actionType: "Caso Trabalhista",
          clientId: s.office.client.id,
          processId: null,
          workflowInstanceId: s.instance.id,
          responsibleId: s.office.executor.id,
          createdById: s.office.titular.id,
          priority: "normal",
          stage: { key: "NOVA" },
        });
        // Checklist da TASK, com `required` preservado (os 3 são opcionais).
        expect(
          tasks[0].checklist.map((item) => [
            item.title,
            item.required,
            item.completed,
          ]),
        ).toEqual([
          ["CTPS / Carteira de Trabalho", false, false],
          ["Documento de identificação (CNH ou RG/CPF)", false, false],
          ["Dados cadastrais completos", false, false],
        ]);
        // Nenhum Process criado para o caso.
        expect(
          await tx.process.count({ where: { clientId: s.office.client.id } }),
        ).toBe(0);
      });
    });

    it("14. ledger: CREATE_TASK com effectKey = taskRef aponta LEGAL_ACTION/id", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await atDocumentos(tx);
        const [task] = await tasksOf(tx, s.instance.id);
        const ledger = await tx.workflowEffect.findUniqueOrThrow({
          where: {
            instanceId_effectKey: {
              instanceId: s.instance.id,
              effectKey: taskRefOf("DOCUMENTOS_INICIAIS"),
            },
          },
        });
        expect(ledger).toMatchObject({
          kind: "CREATE_TASK",
          targetType: "LEGAL_ACTION",
          targetId: task.id,
        });
        expect(s.dispatch.status === "APPLIED" && s.dispatch.effects).toEqual([
          expect.objectContaining({
            kind: "CREATE_TASK",
            executed: true,
            targetType: "LEGAL_ACTION",
            targetId: task.id,
          }),
        ]);
      });
    });

    it.each([
      [
        "16. EXECUTOR User ⇒ ele",
        (o: Office) => ({
          titular: { userId: o.titular.id },
          executor: { userId: o.executor.id },
        }),
        (o: Office) => o.executor.id,
      ],
      [
        "17. EXECUTOR Lawyer externo ⇒ TITULAR",
        (o: Office) => ({
          titular: { userId: o.titular.id },
          executor: { lawyerId: o.lawyer.id },
        }),
        (o: Office) => o.titular.id,
      ],
      [
        "18. sem EXECUTOR ⇒ TITULAR",
        (o: Office) => ({ titular: { userId: o.titular.id } }),
        (o: Office) => o.titular.id,
      ],
    ])("%s", async (_label, assignments, expected) => {
      await inRollback(prisma, async (tx) => {
        const s = await atDocumentos(tx, assignments);
        const [task] = await tasksOf(tx, s.instance.id);
        expect(task.responsibleId).toBe(expected(s.office));
      });
    });

    it("EXECUTOR User que ficou inativo depois da abertura ⇒ TITULAR", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const opened = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
          assignments: {
            titular: { userId: office.titular.id },
            executor: { userId: office.executor.id },
          },
        });
        await tx.user.update({
          where: { id: office.executor.id },
          data: { status: "INACTIVE", active: false },
        });
        const dispatch = await seguir(tx, office, opened.instance);
        const [task] = await tasksOf(tx, dispatch.instance.id);
        expect(task.responsibleId).toBe(office.titular.id);
      });
    });

    it("31(residual). sem TITULAR ativo: tarefa nasce SEM responsável (nunca id inventado) + AuditLog + lembrete ao ator", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const opened = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
        });
        // Titular inativado depois; quem responde a decisão é outro usuário.
        await tx.user.update({
          where: { id: office.titular.id },
          data: { status: "INACTIVE", active: false },
        });
        const { answerCaseDecision } = await import("./case-signals");
        const dispatch = await answerCaseDecision(tx, {
          tenantId: office.tenantId,
          instanceId: opened.instance.id,
          nodeKey: opened.instance.currentNodeKey,
          nodeVisit: opened.instance.nodeVisit,
          optionKey: "SEGUIR",
          actorId: office.other.id,
        });

        const [task] = await tasksOf(tx, dispatch.instance.id);
        expect(task.responsibleId).toBeNull();
        expect(
          await tx.auditLog.findFirst({
            where: {
              action: "WORKFLOW_TASK_UNASSIGNED",
              entityId: String(task.id),
            },
          }),
        ).toMatchObject({
          actorId: office.other.id,
          changes: expect.objectContaining({ assigneeRole: "EXECUTOR" }),
        });
        expect(
          await tx.entityReminder.findFirst({
            where: { targetType: "LEGAL_ACTION", targetId: task.id },
          }),
        ).toMatchObject({ assignedUserId: office.other.id, status: "PENDING" });
      });
    });

    it("decisão pela camada de casos: TASK_COMPLETED genérico é recusado (INTERNAL_SIGNAL_ONLY)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await atDocumentos(tx);
        const [task] = await tasksOf(tx, s.instance.id);
        const { dispatchCaseSignal } = await import("./case-signals");
        await expect(
          dispatchCaseSignal(tx, {
            tenantId: s.office.tenantId,
            instanceId: s.instance.id,
            signal: {
              type: "TASK_COMPLETED",
              signalKey: `task:${task.id}:done`,
              taskRef: taskRefOf("DOCUMENTOS_INICIAIS"),
              taskId: task.id,
              source: "USER",
            } as never,
          }),
        ).rejects.toMatchObject({ code: "INTERNAL_SIGNAL_ONLY" });
      });
    });

    it("caso de outro escritório ⇒ INSTANCE_NOT_FOUND na decisão", async () => {
      await inRollback(prisma, async (tx) => {
        const bundle = await publishCaseBundle(tx);
        const office = await createOffice(tx);
        const otherOffice = await createOffice(tx);
        const opened = await openCase(tx, office, {
          definitionKey: bundle.rootKey,
        });
        await expect(
          seguir(tx, otherOffice, opened.instance),
        ).rejects.toMatchObject({ code: "INSTANCE_NOT_FOUND", status: 404 });
      });
    });
  },
);
