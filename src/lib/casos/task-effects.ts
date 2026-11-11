/**
 * Handlers REAIS dos efeitos de tarefa (Rodada 4A) — ficam na camada de casos
 * porque usam módulos da aplicação (Ações, Lembretes); o runtime genérico não
 * os conhece.
 *
 * - CREATE_TASK → LegalAction (etapa NOVA) do caso, com o checklist da TASK
 *   (`required` preservado) e o responsável resolvido pelo papel do nó.
 * - COMPLETE_TASK (SUPERSEDED) → a LegalAction da TASK abandonada vira
 *   CANCELADA com nota técnica. Nunca CONCLUIDA, nunca DELETE.
 * - SET_PROCESS_STATUS (limitado): sem processo vinculado (caso
 *   pré-contrato) é no-op; com processo, erro explícito até a Rodada 4B.
 */
import { createLegalAction } from "@/lib/acoes/repository";
import { setWorkflowActionTerminalState } from "@/lib/acoes/workflow-task";
import { recordAudit } from "@/lib/audit";
import { createReminder } from "@/lib/reminders/repository";
import type { RequestedEffect } from "@/lib/workflow/engine/types";
import {
  WorkflowRuntimeError,
  type EffectHandler,
  type Tx,
} from "@/lib/workflow/runtime";
import { resolveWorkflowAssignee, type AssigneeResolution } from "./assignee";
import { LEGAL_ACTION_TARGET, TASK_STAGE, type CaseRole } from "./constants";
import { readNodeResponsibility } from "./workflow-tasks";
import { GENERAL_PIPELINE_KEY } from "@/lib/acoes/pipelines";

/**
 * Cenário residual (TITULAR é obrigatório): ninguém resolveu. A tarefa nasce
 * sem responsável — nunca com um id inventado — e fica registrada: AuditLog
 * técnico e, quando há um User ativo por trás da transição, um lembrete
 * (EntityReminder LEGAL_ACTION) para ele.
 */
async function reportUnassignedTask(
  tx: Tx,
  args: {
    actionId: number;
    instanceId: number;
    title: string;
    assigneeRole: CaseRole;
    resolution: AssigneeResolution;
    actorId: number | null;
    now: Date;
  },
): Promise<void> {
  await recordAudit(
    {
      actorId: args.actorId,
      action: "WORKFLOW_TASK_UNASSIGNED",
      entityType: "LegalAction",
      entityId: args.actionId,
      changes: {
        instanceId: args.instanceId,
        assigneeRole: args.assigneeRole,
        reason: args.resolution.reason ?? null,
      },
    },
    tx,
  );
  if (args.actorId === null) return;
  const actor = await tx.user.findUnique({
    where: { id: args.actorId },
    select: { status: true },
  });
  if (actor?.status !== "ACTIVE") return;
  await createReminder(
    {
      targetType: "LEGAL_ACTION",
      targetId: args.actionId,
      title: "Tarefa do caso sem responsável",
      description: `"${args.title}" (caso #${args.instanceId}) não tem ${args.assigneeRole} nem TITULAR ativo. Defina os responsáveis do caso.`,
      assignedUserId: args.actorId,
      dueAt: args.now.toISOString(),
    },
    args.actorId,
    tx,
  );
}

export const createTaskHandler: EffectHandler<"CREATE_TASK"> = {
  kind: "CREATE_TASK",
  async execute(tx, context, effect) {
    const { node } = context;
    if (node.type !== "TASK") {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `CREATE_TASK "${effect.effectKey}" em nó que não é TASK ("${node.key}").`,
        { effectKey: effect.effectKey, nodeKey: node.key },
      );
    }
    const { assigneeRole } = readNodeResponsibility(node);
    const resolution = await resolveWorkflowAssignee(tx, {
      instance: context.instance,
      assigneeRole,
    });
    const action = await createLegalAction(
      {
        title: effect.params.title,
        // Decisão 4A: o tipo da ação é o nome da definition ("Caso
        // Trabalhista", "Perícia Trabalhista"...); o título diz a etapa.
        actionType: context.definition.name,
        clientId: context.instance.clientId,
        // Pré-contrato: o caso ainda não tem processo — nada é criado.
        processId: context.instance.processId ?? undefined,
        responsibleId: resolution.responsibleId ?? undefined,
        priority: "normal",
        checklist: effect.params.checklist.map((item) => ({
          title: item.title,
          completed: false,
          required: item.required,
        })),
        documentIds: [],
      },
      context.actorId,
      tx,
      {
        workflowInstanceId: context.instance.id,
        stageKey: TASK_STAGE.NEW,
        // Tarefas do caso vivem no Geral (as keys de TASK_STAGE são dele).
        pipelineKey: GENERAL_PIPELINE_KEY,
      },
    );
    if (resolution.responsibleId === null) {
      await reportUnassignedTask(tx, {
        actionId: action.id,
        instanceId: context.instance.id,
        title: action.title,
        assigneeRole,
        resolution,
        actorId: context.actorId,
        now: context.now,
      });
    }
    return { targetType: LEGAL_ACTION_TARGET, targetId: action.id };
  },
};

export const completeTaskHandler: EffectHandler<"COMPLETE_TASK"> = {
  kind: "COMPLETE_TASK",
  async execute(tx, context, effect) {
    const { taskRef } = effect.params;
    const created = await tx.workflowEffect.findUnique({
      where: {
        instanceId_effectKey: {
          instanceId: context.instance.id,
          effectKey: taskRef,
        },
      },
    });
    const action =
      created?.kind === "CREATE_TASK" &&
      created.targetType === LEGAL_ACTION_TARGET &&
      created.targetId !== null
        ? await tx.legalAction.findUnique({
            where: { id: created.targetId },
            select: {
              id: true,
              workflowInstanceId: true,
              stage: { select: { key: true } },
            },
          })
        : null;
    if (!action || action.workflowInstanceId !== context.instance.id) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `COMPLETE_TASK "${taskRef}": o ledger do caso #${context.instance.id} não aponta uma tarefa (LegalAction) válida.`,
        { instanceId: context.instance.id, taskRef },
      );
    }
    if (
      action.stage.key !== TASK_STAGE.DONE &&
      action.stage.key !== TASK_STAGE.CANCELED
    ) {
      await setWorkflowActionTerminalState(tx, {
        actionId: action.id,
        stageKey: TASK_STAGE.CANCELED,
        actorId: context.actorId,
        note: `[Workflow] Tarefa encerrada pelo workflow sem conclusão: o caso #${context.instance.id} saiu de "${context.node.label}" por outro caminho (substituída/encerrada).`,
      });
    }
    return { targetType: LEGAL_ACTION_TARGET, targetId: action.id };
  },
};

export const setProcessStatusHandler: EffectHandler<"SET_PROCESS_STATUS"> = {
  kind: "SET_PROCESS_STATUS",
  async execute(_tx, context, requested) {
    // Kind agrupado com outros no RequestedEffect: o Extract não o resolve.
    const effect = requested as RequestedEffect;
    // Caso pré-contrato (ex.: DESISTENCIA antes da assinatura): não há
    // processo para atualizar — o efeito conclui sem alvo, e nenhum Process
    // é criado.
    if (context.instance.processId === null) return null;
    throw new WorkflowRuntimeError(
      "EFFECT_HANDLER_MISSING",
      `SET_PROCESS_STATUS "${effect.effectKey}": o caso #${context.instance.id} já tem processo (#${context.instance.processId}) — a integração com Processos chega na Rodada 4B.`,
      {
        effectKey: effect.effectKey,
        instanceId: context.instance.id,
        processId: context.instance.processId,
      },
    );
  },
};
