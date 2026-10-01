/**
 * Erros da camada de execução (Rodada 2B). Seguem o padrão do motor:
 * `code` estável + `status` HTTP (herdam de WorkflowError, que
 * `handleApiError` já converte). Concorrência reusa WorkflowConcurrencyError
 * do motor (STALE_STATE, 409).
 */
import { WorkflowError } from "../engine/errors";

const STATUS = {
  /** WorkflowInstance inexistente. */
  INSTANCE_NOT_FOUND: 404,
  /** WorkflowDefinition inexistente (id). */
  DEFINITION_NOT_FOUND: 404,
  /** Process inexistente (ingestão de JudicialEvent). */
  PROCESS_NOT_FOUND: 404,
  /** Caso raiz novo só nasce de versão PUBLISHED. */
  DEFINITION_NOT_STARTABLE: 409,
  /** DRAFT nunca dirige instância (nem existente, nem subfluxo). */
  DEFINITION_NOT_EXECUTABLE: 409,
  /** Subfluxo sem definition com a MESMA versão do pai (erro de
   * configuração do bundle — rollback). */
  SUBFLOW_DEFINITION_NOT_FOUND: 422,
  /** Já existe caso raiz para o Process (UNIQUE rootProcessId). */
  ROOT_ALREADY_EXISTS: 409,
  /** Mesma signalKey reaplicada com conteúdo diferente. */
  IDEMPOTENCY_KEY_REUSED: 409,
  /** Mesma requestKey de START com outra intenção (definition, cliente,
   * atendimento, processo, contexto...). */
  START_REQUEST_KEY_REUSED: 409,
  /** START sem requestKey válida. */
  INVALID_START_REQUEST: 400,
  /** Sinal que só o próprio runtime produz (SUBFLOW_ENDED) enviado de fora
   * pelo dispatch público. */
  INTERNAL_SIGNAL_ONLY: 400,
  /** Cascata de SUBFLOW_ENDED passou do limite numa única operação —
   * definitions que se realimentam (ex.: subfluxo que já nasce encerrado e
   * um pai que o reabre para sempre). Rollback. */
  SUBFLOW_PROPAGATION_LIMIT: 422,
  /** Efeito pedido pelo motor sem handler registrado — nunca é ignorado. */
  EFFECT_HANDLER_MISSING: 500,
  /** Banco não bate com o que o motor gravou (metadado ausente, visita
   * divergente, ledger de spawn inválido...). */
  STATE_INCONSISTENT: 500,
  /** Entrada inválida na ingestão de JudicialEvent. */
  INVALID_JUDICIAL_EVENT: 400,
} as const;

export type WorkflowRuntimeErrorCode = keyof typeof STATUS;

export class WorkflowRuntimeError extends WorkflowError {
  constructor(
    code: WorkflowRuntimeErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message, code, STATUS[code], details);
  }
}
