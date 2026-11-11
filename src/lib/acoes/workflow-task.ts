/**
 * Caminho INTERNO de estado terminal de uma TAREFA DO WORKFLOW (LegalAction
 * com workflowInstanceId) — usado só pela camada de casos (src/lib/casos:
 * conclusão da tarefa e COMPLETE_TASK). As operações genéricas de Ações
 * (Kanban, edição, exclusão) recusam terminal em tarefa de workflow com
 * WORKFLOW_TASK_MANAGED; este helper não tem flag de bypass, não aceita ação
 * avulsa e nenhuma rota o importa.
 */
import type { DbClient } from "@/lib/db-transaction";
import { CaseError } from "@/lib/casos/errors";
import type { TERMINAL_ACTION_STAGE_KEYS } from "./constants";

export type TerminalStageKey = (typeof TERMINAL_ACTION_STAGE_KEYS)[number];

/** Etapa ativa do Kanban por key — no pipeline da tarefa (cada pipeline
 * repete as keys reservadas; ver src/lib/acoes/pipelines.ts). */
export async function findActiveStageByKey(
  db: DbClient,
  key: string,
  pipelineId?: number,
): Promise<{ id: number; key: string }> {
  const stage = await db.legalActionStage.findFirst({
    where: { key, active: true, ...(pipelineId ? { pipelineId } : {}) },
    select: { id: true, key: true },
  });
  if (!stage) {
    throw new Error(
      `Etapa "${key}" do Kanban de ações não está configurada (ou foi desativada).`,
    );
  }
  return stage;
}

const appendNote = (current: string | null, note: string) =>
  current ? `${current}\n\n${note}` : note;

/**
 * Move a tarefa para CONCLUIDA/CANCELADA e grava o histórico de etapa (e a
 * nota técnica, se houver). Já na etapa pedida ⇒ nada muda. Precisa rodar
 * na transação do chamador (tx), que já validou a tarefa.
 */
export async function setWorkflowActionTerminalState(
  db: DbClient,
  args: {
    actionId: number;
    stageKey: TerminalStageKey;
    actorId: number | null;
    note?: string;
  },
): Promise<void> {
  const action = await db.legalAction.findUnique({
    where: { id: args.actionId },
    select: {
      id: true,
      stageId: true,
      notes: true,
      workflowInstanceId: true,
      stage: { select: { pipelineId: true } },
    },
  });
  if (!action || action.workflowInstanceId === null) {
    throw new CaseError(
      "WORKFLOW_TASK_NOT_FOUND",
      `Ação #${args.actionId} não é tarefa de workflow.`,
      { actionId: args.actionId },
    );
  }
  const stage = await findActiveStageByKey(
    db,
    args.stageKey,
    action.stage.pipelineId,
  );
  if (action.stageId === stage.id) return;
  await db.legalAction.update({
    where: { id: action.id },
    data: {
      stageId: stage.id,
      ...(args.note && { notes: appendNote(action.notes, args.note) }),
    },
  });
  await db.legalActionStageHistory.create({
    data: {
      actionId: action.id,
      fromStageId: action.stageId,
      toStageId: stage.id,
      changedById: args.actorId,
    },
  });
}
