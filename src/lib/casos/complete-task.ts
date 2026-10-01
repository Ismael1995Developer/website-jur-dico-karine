/**
 * completeWorkflowTask — conclusão ATÔMICA de uma tarefa do caso (Rodada
 * 4A): a LegalAction vira CONCLUIDA e o workflow recebe TASK_COMPLETED na
 * MESMA transação (a próxima tarefa/efeitos nascem nela também). Nunca
 * existe "ação concluída com o caso parado na TASK" nem o contrário:
 * qualquer falha desfaz tudo.
 *
 * ORDEM DE TRAVA (obrigatória): 1) WorkflowInstance, 2) LegalAction. É a
 * ordem do dispatch — o CAS trava a instância e só depois um COMPLETE_TASK
 * (global/override saindo da TASK) mexe na ação. Travar a ação primeiro
 * formaria ciclo de espera com essa transição concorrente.
 *
 * Idempotência: sinal `task:{actionId}:done` (determinístico). Ação já
 * CONCLUIDA com essa transição gravada ⇒ ALREADY_COMPLETED sem escrita;
 * CONCLUIDA sem ela ⇒ STATE_INCONSISTENT (nunca esconder corrupção).
 */
import type { WorkflowInstance } from "@prisma/client";
import { getLegalAction } from "@/lib/acoes/repository";
import type { LegalActionDTO } from "@/lib/acoes/types";
import { setWorkflowActionTerminalState } from "@/lib/acoes/workflow-task";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { WorkflowSignalNotAcceptedError } from "@/lib/workflow/engine/errors";
import { workflowKeys } from "@/lib/workflow/engine/keys";
import {
  WorkflowRuntimeError,
  dispatchWorkflow,
  type DispatchResult,
  type Tx,
} from "@/lib/workflow/runtime";
import {
  CASE_TRANSACTION,
  DOMAIN_COMPLETED_CAPABILITIES,
  TASK_STAGE,
} from "./constants";
import { CaseError } from "./errors";
import { caseRuntimeOptions } from "./registry";
import { loadInstanceOrThrow, lockInstance } from "./tree";
import { findTaskOfAction } from "./workflow-tasks";

export interface CompleteWorkflowTaskInput {
  actionId: number;
  actorId: number;
  /** Observação da conclusão — vai para o histórico do caso (payload). */
  note?: string;
}

export type CompleteWorkflowTaskResult =
  | {
      status: "COMPLETED";
      action: LegalActionDTO;
      instance: WorkflowInstance;
      dispatch: DispatchResult;
    }
  | {
      status: "ALREADY_COMPLETED";
      action: LegalActionDTO;
      instance: WorkflowInstance;
      transitionId: number;
    };

/** Pendências mostradas no erro (a lista completa fica no checklist). */
const MAX_PENDING_LISTED = 10;

async function lockLegalAction(tx: Tx, actionId: number): Promise<void> {
  await tx.$queryRaw`
    SELECT "id" FROM "LegalAction" WHERE "id" = ${actionId}
    FOR NO KEY UPDATE`;
}

const inconsistent = (message: string, details: Record<string, unknown>) =>
  new WorkflowRuntimeError("STATE_INCONSISTENT", message, details);

export async function completeWorkflowTask(
  db: DbClient,
  input: CompleteWorkflowTaskInput,
  options: { now?: Date } = {},
): Promise<CompleteWorkflowTaskResult> {
  const { actionId } = input;
  return runInTransaction(
    db,
    async (tx) => {
      const found = await tx.legalAction.findUnique({
        where: { id: actionId },
        select: { workflowInstanceId: true },
      });
      if (!found) {
        throw new CaseError(
          "WORKFLOW_TASK_NOT_FOUND",
          `Ação #${actionId} não encontrada.`,
          {
            actionId,
          },
        );
      }
      if (found.workflowInstanceId === null) {
        throw new CaseError(
          "WORKFLOW_TASK_NOT_FOUND",
          `Ação #${actionId} é avulsa (não é tarefa de caso): segue o fluxo do Kanban.`,
          { actionId },
        );
      }
      const instanceId = found.workflowInstanceId;

      // 1) instância, 2) ação — nunca o inverso (ver cabeçalho).
      await lockInstance(tx, instanceId);
      await lockLegalAction(tx, actionId);

      const instance = await loadInstanceOrThrow(tx, instanceId);
      const action = await tx.legalAction.findUniqueOrThrow({
        where: { id: actionId },
        select: {
          stage: { select: { key: true } },
          checklist: {
            where: { removedAt: null, required: true },
            orderBy: [{ position: "asc" }, { id: "asc" }],
            select: { title: true, completed: true, completedAt: true },
          },
        },
      });
      const task = await findTaskOfAction(tx, {
        instanceId,
        definitionId: instance.definitionId,
        actionId,
      });
      if (!task) {
        throw inconsistent(
          `Ação #${actionId} é tarefa do caso #${instanceId}, mas nenhum CREATE_TASK do ledger aponta para ela.`,
          { actionId, instanceId },
        );
      }

      const signalKey = workflowKeys.taskCompleted(actionId);
      if (action.stage.key === TASK_STAGE.DONE) {
        const transition = await tx.workflowTransition.findUnique({
          where: { instanceId_signalKey: { instanceId, signalKey } },
          select: { id: true },
        });
        if (!transition) {
          throw inconsistent(
            `Ação #${actionId} está CONCLUIDA, mas o caso #${instanceId} não registrou a conclusão (${signalKey}).`,
            { actionId, instanceId, signalKey },
          );
        }
        return {
          status: "ALREADY_COMPLETED",
          action: (await getLegalAction(actionId, tx))!,
          instance,
          transitionId: transition.id,
        };
      }
      if (action.stage.key === TASK_STAGE.CANCELED) {
        throw new CaseError(
          "WORKFLOW_TASK_NOT_ACTIVE",
          `Ação #${actionId} foi cancelada pelo caso (a etapa foi abandonada).`,
          { actionId, instanceId },
        );
      }
      if (instance.status === "PAUSED") {
        throw new WorkflowSignalNotAcceptedError(
          "INSTANCE_PAUSED",
          `Caso #${instanceId} está suspenso: a tarefa só conclui depois do RESUME.`,
          { instanceId, actionId },
        );
      }
      if (instance.status !== "ACTIVE") {
        throw new WorkflowSignalNotAcceptedError(
          "INSTANCE_NOT_ACTIVE",
          `Caso #${instanceId} está ${instance.status}.`,
          { instanceId, actionId },
        );
      }
      const current = workflowKeys.taskRef(
        instance.currentNodeKey,
        instance.nodeVisit,
      );
      if (task.taskRef !== current) {
        throw new CaseError(
          "WORKFLOW_TASK_NOT_ACTIVE",
          `Ação #${actionId} não é a tarefa atual do caso #${instanceId}.`,
          { actionId, instanceId, taskRef: task.taskRef, current },
        );
      }
      if (DOMAIN_COMPLETED_CAPABILITIES.has(task.responsibility.capability)) {
        throw new CaseError(
          "WORKFLOW_TASK_REQUIRES_DOMAIN_OPERATION",
          `"${task.node.label}" conclui pela operação do módulo (${task.responsibility.capability}), não pela conclusão genérica de tarefa.`,
          { actionId, capability: task.responsibility.capability },
        );
      }
      const pending = action.checklist
        .filter((item) => !item.completed || item.completedAt === null)
        .map((item) => item.title);
      if (pending.length > 0) {
        throw new CaseError(
          "REQUIRED_CHECKLIST_PENDING",
          `Itens obrigatórios pendentes: ${pending.slice(0, MAX_PENDING_LISTED).join("; ")}.`,
          {
            actionId,
            pending: pending.slice(0, MAX_PENDING_LISTED),
            total: pending.length,
          },
        );
      }

      await setWorkflowActionTerminalState(tx, {
        actionId,
        stageKey: TASK_STAGE.DONE,
        actorId: input.actorId,
      });
      const dispatch = await dispatchWorkflow(
        tx,
        {
          instanceId,
          signal: {
            type: "TASK_COMPLETED",
            signalKey,
            taskRef: task.taskRef,
            taskId: actionId,
            source: "USER",
            actorId: input.actorId,
            ...(input.note && { payload: { note: input.note } }),
          },
        },
        caseRuntimeOptions(options.now),
      );
      if (dispatch.status !== "APPLIED") {
        throw inconsistent(
          `O caso #${instanceId} já registrava a conclusão da ação #${actionId}, mas ela não estava CONCLUIDA.`,
          { actionId, instanceId, signalKey },
        );
      }
      return {
        status: "COMPLETED",
        action: (await getLegalAction(actionId, tx))!,
        instance: dispatch.instance,
        dispatch,
      };
    },
    CASE_TRANSACTION,
  );
}
