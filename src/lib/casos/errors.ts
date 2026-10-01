/**
 * Erros de domínio da camada de CASOS (Rodada 4A). Mesmo padrão do runtime:
 * `code` estável + `status` HTTP (herdam de WorkflowError, que
 * `handleApiError` já converte). Códigos que o runtime/motor já têm são
 * reaproveitados de lá (START_REQUEST_KEY_REUSED, DEFINITION_NOT_STARTABLE,
 * INSTANCE_PAUSED, INSTANCE_NOT_ACTIVE, TASK_MISMATCH, STALE_STATE,
 * IDEMPOTENCY_KEY_REUSED, STATE_INCONSISTENT...) — nada de sinônimo aqui.
 *
 * Este arquivo não importa nada da aplicação: o módulo de Ações também o usa
 * (WORKFLOW_TASK_MANAGED) sem criar ciclo com src/lib/casos.
 */
import { WorkflowError } from "@/lib/workflow/engine/errors";

const STATUS = {
  /** Nenhuma WorkflowDefinition com esta key. */
  CASE_DEFINITION_NOT_FOUND: 404,
  /** Responsáveis inválidos (formato, pessoa inexistente/inativa, fora do
   * escritório, TITULAR externo/ausente, TITULAR encerrado sem substituto). */
  CASE_ASSIGNMENT_INVALID: 422,
  /** O papel mudou enquanto a operação acontecia (ou já está ocupado /
   * vazio ao contrário do esperado). */
  CASE_ROLE_CONFLICT: 409,
  /** Ação inexistente ou avulsa (sem workflowInstanceId). */
  WORKFLOW_TASK_NOT_FOUND: 404,
  /** A tarefa não é a tarefa ATUAL do caso (já cancelada/abandonada). */
  WORKFLOW_TASK_NOT_ACTIVE: 409,
  /** Item obrigatório do checklist ainda não concluído. */
  REQUIRED_CHECKLIST_PENDING: 409,
  /** Tarefa que só conclui pela operação do módulo (assinatura, protocolo). */
  WORKFLOW_TASK_REQUIRES_DOMAIN_OPERATION: 409,
  /** Operação genérica de Ações (Kanban/edição/exclusão) sobre tarefa do
   * workflow — conclusão, cancelamento e vínculos são do caso. */
  WORKFLOW_TASK_MANAGED: 409,
} as const;

export type CaseErrorCode = keyof typeof STATUS;

export class CaseError extends WorkflowError {
  constructor(
    code: CaseErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message, code, STATUS[code], details);
  }
}
