/**
 * Erros da publicação de bundle (Rodada 3D). Mesmo padrão do runtime:
 * `code` estável + `status` HTTP (herdam de WorkflowError). Todo erro é
 * lançado ANTES de qualquer escrita ou dentro da transação da publicação —
 * nunca sobra bundle parcialmente publicado.
 */
import { WorkflowError } from "../engine/errors";

const STATUS = {
  /** Bundle de código inválido (validator, compile, identidade das linhas).
   * Nada foi lido nem escrito no banco. */
  BUNDLE_VALIDATION_ERROR: 422,
  /** Só parte do bundle existe no banco (ou mistura DRAFT/PUBLISHED). Nunca
   * é completado em silêncio. */
  BUNDLE_PARTIAL_STATE: 409,
  /** Mesma key/version no banco com conteúdo diferente do código. Nunca é
   * sobrescrito: mudar a definition exige versão nova do bundle. */
  BUNDLE_VERSION_CONFLICT: 409,
  /** Versão retirada — o publisher não reativa (RETIRED → PUBLISHED). */
  BUNDLE_RETIRED: 409,
  /** actorId que não é inteiro positivo ou não é User existente. */
  BUNDLE_ACTOR_INVALID: 422,
  /** Invariante do próprio publisher violada (não deveria acontecer com as
   * travas da transação). Rollback. */
  BUNDLE_STATE_INCONSISTENT: 500,
} as const;

export type WorkflowPublishErrorCode = keyof typeof STATUS;

export class WorkflowPublishError extends WorkflowError {
  constructor(
    code: WorkflowPublishErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message, code, STATUS[code], details);
  }
}
