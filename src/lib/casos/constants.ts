/**
 * Vocabulário da camada de casos (Rodada 4A).
 */

/** Papéis de CaseAssignment (mesmo CHECK do banco). */
export const CASE_ROLES = ["TITULAR", "PROCESSUAL", "EXECUTOR"] as const;
export type CaseRole = (typeof CASE_ROLES)[number];

export const isCaseRole = (value: unknown): value is CaseRole =>
  typeof value === "string" &&
  (CASE_ROLES as readonly string[]).includes(value);

/** WorkflowEffect.targetType de uma tarefa (mesma convenção de
 * WORKFLOW_INSTANCE e de EntityReminder.targetType). */
export const LEGAL_ACTION_TARGET = "LEGAL_ACTION";

/** Etapas do Kanban usadas pela camada de casos. */
export const TASK_STAGE = {
  NEW: "NOVA",
  DONE: "CONCLUIDA",
  CANCELED: "CANCELADA",
} as const;

/**
 * Capacidades cuja tarefa só conclui pela OPERAÇÃO DO MÓDULO (assinatura do
 * contrato, protocolo) — nunca pela conclusão genérica de tarefa: a própria
 * operação manda os dados do TASK_COMPLETED (contractId, processId,
 * número do protocolo...). Integração na Rodada 4B.
 */
export const DOMAIN_COMPLETED_CAPABILITIES: ReadonlySet<string> = new Set([
  "CONTRACT_SIGN",
  "PROCESS_PROTOCOL",
]);

/** Caso ainda vivo (troca de responsável só faz sentido nele). */
export const LIVE_CASE_STATUSES: readonly string[] = ["ACTIVE", "PAUSED"];

/** Operações de caso esperam travas de linha (raiz/tarefa) de propósito. */
export const CASE_TRANSACTION = { maxWait: 10_000, timeout: 30_000 };
