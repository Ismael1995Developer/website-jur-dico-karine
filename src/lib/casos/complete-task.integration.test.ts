/**
 * completeWorkflowTask, COMPLETE_TASK e as proteções das tarefas do workflow
 * contra PostgreSQL REAL (Rodada 4A). Tudo em `inRollback` (o publisher, o
 * caso e as tarefas nunca ficam no banco). Rollback com COMMIT real e
 * concorrência ficam em concurrency.integration.test.ts.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import {
  createLegalAction,
  deleteLegalAction,
  moveLegalAction,
  updateLegalAction,
} from "@/lib/acoes/repository";
import { setWorkflowActionTerminalState } from "@/lib/acoes/workflow-task";
import { readTransitionMetadata } from "@/lib/workflow/runtime/metadata";
import { completeWorkflowTask } from "./complete-task";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  globalAction,
  inRollback,
  isLocalDb,
  manualOverride,
  openAtDocumentos,
  taskRefOf,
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

const stageId = async (db: Db, key: string) =>
  (await db.legalActionStage.findFirstOrThrow({ where: { key } })).id;

const complete = (db: Db, actionId: number, actorId: number, note?: string) =>
  completeWorkflowTask(db, { actionId, actorId, note });

describe.skipIf(!isLocalDb)(
  "casos — conclusão de tarefa e proteções (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    afterAll(() => prisma.$disconnect());

    it("19/23. concluir DOCUMENTOS (checklist opcional pendente não bloqueia): ação CONCLUIDA, caso em CONTRATACAO e a nova tarefa criada — na mesma transação", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const result = await complete(
          tx,
          s.task.id,
          s.office.executor.id,
          "docs ok",
        );

        expect(result.status).toBe("COMPLETED");
        expect(result.instance).toMatchObject({
          currentNodeKey: "CONTRATACAO",
          boardColumn: "CONTRATACAO",
          status: "ACTIVE",
        });
        const tasks = await tasksOf(tx, s.instance.id);
        expect(tasks.map((t) => [t.title, t.stage.key])).toEqual([
          ["Documentos iniciais", "CONCLUIDA"],
          ["Contratação", "NOVA"],
        ]);
        expect(tasks[1]).toMatchObject({
          actionType: "Caso Trabalhista",
          responsibleId: s.office.titular.id, // CONTRATACAO pede TITULAR
          processId: null,
          workflowInstanceId: s.instance.id,
        });
        expect(tasks[1].checklist.map((i) => [i.title, i.required])).toEqual([
          ["Contrato de honorários", false],
          ["Procuração", false],
          ["Declaração de hipossuficiência", false],
        ]);
        // Histórico de etapa da ação concluída.
        expect(
          await tx.legalActionStageHistory.findFirst({
            where: {
              actionId: s.task.id,
              toStageId: await stageId(tx, "CONCLUIDA"),
            },
          }),
        ).toMatchObject({ changedById: s.office.executor.id });
        // Sinal determinístico, com taskId/taskRef e a observação.
        const transition = await tx.workflowTransition.findUniqueOrThrow({
          where: {
            instanceId_signalKey: {
              instanceId: s.instance.id,
              signalKey: `task:${s.task.id}:done`,
            },
          },
        });
        expect(transition).toMatchObject({
          signalType: "TASK_COMPLETED",
          fromNodeKey: "DOCUMENTOS_INICIAIS",
          toNodeKey: "CONTRATACAO",
          actorId: s.office.executor.id,
        });
        expect(
          readTransitionMetadata(transition.payload)?.signal,
        ).toMatchObject({
          taskId: s.task.id,
          taskRef: taskRefOf("DOCUMENTOS_INICIAIS"),
        });
        expect(transition.payload).toMatchObject({
          signalPayload: { note: "docs ok" },
        });
      });
    });

    it("29. conclusão normal NÃO executa COMPLETE_TASK para a mesma saída", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const result = await complete(tx, s.task.id, s.office.titular.id);

        expect(
          result.status === "COMPLETED" &&
            result.dispatch.status === "APPLIED" &&
            result.dispatch.effects.map((e) => e.kind),
        ).toEqual(["CREATE_TASK"]);
        expect(
          await tx.workflowEffect.count({
            where: { instanceId: s.instance.id, kind: "COMPLETE_TASK" },
          }),
        ).toBe(0);
      });
    });

    it("25. retry da conclusão ⇒ ALREADY_COMPLETED, sem escrita nova", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await complete(tx, s.task.id, s.office.titular.id);
        const transitions = await tx.workflowTransition.count({
          where: { instanceId: s.instance.id },
        });
        const actions = await tx.legalAction.count({
          where: { workflowInstanceId: s.instance.id },
        });

        const again = await complete(tx, s.task.id, s.office.titular.id);

        expect(again).toMatchObject({
          status: "ALREADY_COMPLETED",
          action: { id: s.task.id, stage: { key: "CONCLUIDA" } },
          instance: { currentNodeKey: "CONTRATACAO" },
        });
        expect(
          await tx.workflowTransition.count({
            where: { instanceId: s.instance.id },
          }),
        ).toBe(transitions);
        expect(
          await tx.legalAction.count({
            where: { workflowInstanceId: s.instance.id },
          }),
        ).toBe(actions);
      });
    });

    it("26/30. CONTRATACAO (CONTRACT_SIGN) ⇒ WORKFLOW_TASK_REQUIRES_DOMAIN_OPERATION; ela fica aberta", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await complete(tx, s.task.id, s.office.titular.id);
        const [, contratacao] = await tasksOf(tx, s.instance.id);

        await expect(
          complete(tx, contratacao.id, s.office.titular.id),
        ).rejects.toMatchObject({
          code: "WORKFLOW_TASK_REQUIRES_DOMAIN_OPERATION",
          status: 409,
          details: expect.objectContaining({ capability: "CONTRACT_SIGN" }),
        });
        const [, after] = await tasksOf(tx, s.instance.id);
        expect(after.stage.key).toBe("NOVA");
        expect(
          (
            await tx.workflowInstance.findUniqueOrThrow({
              where: { id: s.instance.id },
            })
          ).currentNodeKey,
        ).toBe("CONTRATACAO");
      });
    });

    it("20. item obrigatório pendente bloqueia (e lista os títulos); concluído, libera", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await updateLegalAction(
          s.task.id,
          {
            checklist: [
              {
                title: "Comprovante de residência",
                completed: false,
                required: true,
              },
            ],
          },
          s.office.titular.id,
          tx,
        );

        await expect(
          complete(tx, s.task.id, s.office.titular.id),
        ).rejects.toMatchObject({
          code: "REQUIRED_CHECKLIST_PENDING",
          status: 409,
          details: expect.objectContaining({
            pending: ["Comprovante de residência"],
            total: 1,
          }),
        });
        expect((await tasksOf(tx, s.instance.id))[0].stage.key).toBe("NOVA");

        const item = (await tasksOf(tx, s.instance.id))[0].checklist.find(
          (i) => i.title === "Comprovante de residência",
        )!;
        await updateLegalAction(
          s.task.id,
          { checklist: [{ id: item.id, title: item.title, completed: true }] },
          s.office.titular.id,
          tx,
        );
        const done = await complete(tx, s.task.id, s.office.titular.id);
        expect(done.status).toBe("COMPLETED");
      });
    });

    it("21/22. tarefa do workflow: remover item obrigatório ou torná-lo opcional ⇒ WORKFLOW_TASK_MANAGED", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await updateLegalAction(
          s.task.id,
          {
            checklist: [
              {
                title: "Procuração assinada",
                completed: false,
                required: true,
              },
            ],
          },
          s.office.titular.id,
          tx,
        );
        const item = (await tasksOf(tx, s.instance.id))[0].checklist.find(
          (i) => i.title === "Procuração assinada",
        )!;

        await expect(
          updateLegalAction(
            s.task.id,
            { checklistRemovedIds: [item.id] },
            s.office.titular.id,
            tx,
          ),
        ).rejects.toMatchObject({ code: "WORKFLOW_TASK_MANAGED" });
        await expect(
          updateLegalAction(
            s.task.id,
            {
              checklist: [
                {
                  id: item.id,
                  title: item.title,
                  completed: false,
                  required: false,
                },
              ],
            },
            s.office.titular.id,
            tx,
          ),
        ).rejects.toMatchObject({ code: "WORKFLOW_TASK_MANAGED" });
        const after = (await tasksOf(tx, s.instance.id))[0].checklist.find(
          (i) => i.id === item.id,
        )!;
        expect(after).toMatchObject({ required: true, removedAt: null });
      });
    });

    it("27. GLOBAL_ACTION saindo da TASK (ENCERRAR_OUTRO) ⇒ ação CANCELADA com nota técnica; ledger COMPLETE_TASK → LEGAL_ACTION", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const result = await globalAction(
          tx,
          s.office,
          s.instance.id,
          "ENCERRAR_OUTRO",
        );

        expect(result.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "OUTRO",
        });
        const [task] = await tasksOf(tx, s.instance.id);
        expect(task.stage.key).toBe("CANCELADA");
        expect(task.notes).toMatch(
          /\[Workflow\] Tarefa encerrada pelo workflow sem conclusão/,
        );
        expect(
          await tx.workflowEffect.findUniqueOrThrow({
            where: {
              instanceId_effectKey: {
                instanceId: s.instance.id,
                effectKey: `${taskRefOf("DOCUMENTOS_INICIAIS")}:complete`,
              },
            },
          }),
        ).toMatchObject({
          kind: "COMPLETE_TASK",
          targetType: "LEGAL_ACTION",
          targetId: task.id,
        });
        // Tarefa cancelada não se conclui mais.
        await expect(
          complete(tx, task.id, s.office.titular.id),
        ).rejects.toMatchObject({
          code: "WORKFLOW_TASK_NOT_ACTIVE",
        });
      });
    });

    it("28. MANUAL_OVERRIDE saindo da TASK ⇒ ação CANCELADA (nunca CONCLUIDA, nunca apagada)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const result = await manualOverride(
          tx,
          s.office,
          s.instance.id,
          "ANALISE_VIABILIDADE",
        );

        expect(result.instance.currentNodeKey).toBe("ANALISE_VIABILIDADE");
        const tasks = await tasksOf(tx, s.instance.id);
        expect(tasks.map((t) => [t.id, t.stage.key])).toEqual([
          [s.task.id, "CANCELADA"],
        ]);
      });
    });

    it("41. DESISTENCIA antes do contrato: encerra o caso, cancela a tarefa, SET_PROCESS_STATUS no-op, nenhum Process", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const result = await globalAction(
          tx,
          s.office,
          s.instance.id,
          "DESISTENCIA",
          {
            motivo: "cliente desistiu",
          },
        );

        expect(result.instance).toMatchObject({
          status: "CLOSED",
          closeReason: "DESISTENCIA",
        });
        expect((await tasksOf(tx, s.instance.id))[0].stage.key).toBe(
          "CANCELADA",
        );
        const setStatus = await tx.workflowEffect.findFirstOrThrow({
          where: { instanceId: s.instance.id, kind: "SET_PROCESS_STATUS" },
        });
        expect(setStatus).toMatchObject({ targetType: null, targetId: null });
        expect(
          await tx.process.count({ where: { clientId: s.office.client.id } }),
        ).toBe(0);
      });
    });

    it("caso suspenso ⇒ INSTANCE_PAUSED; a ação continua aberta", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await globalAction(tx, s.office, s.instance.id, "SUSPENDER");
        await expect(
          complete(tx, s.task.id, s.office.titular.id),
        ).rejects.toMatchObject({
          code: "INSTANCE_PAUSED",
        });
        expect((await tasksOf(tx, s.instance.id))[0].stage.key).toBe("NOVA");
      });
    });

    it("ação CONCLUIDA sem a transição correspondente ⇒ STATE_INCONSISTENT (não esconde corrupção)", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        await setWorkflowActionTerminalState(tx, {
          actionId: s.task.id,
          stageKey: "CONCLUIDA",
          actorId: null,
        });
        await expect(
          complete(tx, s.task.id, s.office.titular.id),
        ).rejects.toMatchObject({
          code: "STATE_INCONSISTENT",
        });
      });
    });

    it("31/32/33/34. Kanban/CRUD genérico sobre a tarefa: CONCLUIDA, CANCELADA, exclusão, cliente e processo ⇒ WORKFLOW_TASK_MANAGED; NOVA ↔ EM_ANDAMENTO, notas e delegação seguem", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const actor = s.office.titular.id;
        const managed = { code: "WORKFLOW_TASK_MANAGED", status: 409 };

        await expect(
          moveLegalAction(s.task.id, await stageId(tx, "CONCLUIDA"), actor, tx),
        ).rejects.toMatchObject(managed);
        await expect(
          moveLegalAction(s.task.id, await stageId(tx, "CANCELADA"), actor, tx),
        ).rejects.toMatchObject(managed);
        await expect(
          deleteLegalAction(s.task.id, actor, tx),
        ).rejects.toMatchObject(managed);
        const otherClient = await tx.client.create({
          data: { name: "Outro cliente", tenantId: s.office.tenantId },
        });
        await expect(
          updateLegalAction(s.task.id, { clientId: otherClient.id }, actor, tx),
        ).rejects.toMatchObject(managed);
        const process = await tx.process.create({
          data: {
            clientId: s.office.client.id,
            area: "trabalhista",
            status: "pre_protocolo",
          },
        });
        await expect(
          updateLegalAction(s.task.id, { processId: process.id }, actor, tx),
        ).rejects.toMatchObject(managed);

        const moved = await moveLegalAction(
          s.task.id,
          await stageId(tx, "EM_ANDAMENTO"),
          actor,
          tx,
        );
        expect(moved.stage.key).toBe("EM_ANDAMENTO");
        const back = await moveLegalAction(
          s.task.id,
          await stageId(tx, "NOVA"),
          actor,
          tx,
        );
        expect(back.stage.key).toBe("NOVA");
        const edited = await updateLegalAction(
          s.task.id,
          {
            notes: "cliente vai trazer amanhã",
            responsibleId: s.office.other.id,
          },
          actor,
          tx,
        );
        expect(edited).toMatchObject({
          notes: "cliente vai trazer amanhã",
          responsibleId: s.office.other.id,
          workflowInstanceId: s.instance.id,
        });
        // E a conclusão pelo caso segue funcionando.
        expect((await complete(tx, s.task.id, actor)).status).toBe("COMPLETED");
      });
    });

    it("30. ação AVULSA continua igual (criar, concluir no Kanban, excluir) e não é tarefa de caso", async () => {
      await inRollback(prisma, async (tx) => {
        const s = await openAtDocumentos(tx);
        const actor = s.office.titular.id;
        const avulsa = await createLegalAction(
          {
            title: "Ligar para o cliente",
            actionType: "Atendimento",
            clientId: s.office.client.id,
            priority: "normal",
            checklist: [{ title: "Obrigatório legado", completed: false }],
            documentIds: [],
          },
          actor,
          tx,
        );
        expect(avulsa.workflowInstanceId).toBeNull();
        // Legado: item required=true pendente NÃO bloqueia o Kanban.
        const concluded = await moveLegalAction(
          avulsa.id,
          await stageId(tx, "CONCLUIDA"),
          actor,
          tx,
        );
        expect(concluded.stage.key).toBe("CONCLUIDA");
        await expect(complete(tx, avulsa.id, actor)).rejects.toMatchObject({
          code: "WORKFLOW_TASK_NOT_FOUND",
        });
        await deleteLegalAction(avulsa.id, actor, tx);
        expect(
          await tx.legalAction.findUnique({ where: { id: avulsa.id } }),
        ).toBeNull();
      });
    });
  },
);
