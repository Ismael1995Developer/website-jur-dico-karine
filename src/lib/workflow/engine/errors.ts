/**
 * Erros de domínio do motor de workflow. Todos carregam `code` (estável,
 * para backend/testes) e `status` (HTTP) — `handleApiError` (src/lib/api.ts)
 * já converte qualquer erro com `status` numérico em resposta JSON.
 *
 * Padrão de rejeição: `decide()` LANÇA um destes erros sempre que o sinal
 * não pode ser aplicado (inclusive "evento que não interessa a este nó") —
 * nunca devolve um resultado "rejeitado". Quem chama (Rodada 2B) decide o
 * que fazer com cada código (ex.: marcar um JudicialEvent como não aplicado).
 */
import type { WorkflowGraphIssue } from "../definition/types";

export class WorkflowError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Definition inválida (schema, grafo, engineVersion, checksum) — ou um
 * problema que só aparece ao executar uma definition (ex.: conflito de
 * caminho no contexto). */
export class WorkflowDefinitionError extends WorkflowError {
  constructor(
    message: string,
    public readonly issues: WorkflowGraphIssue[] = [],
    code = "INVALID_DEFINITION",
  ) {
    super(message, code, 422, { issues });
  }
}

/** Nó inexistente: destino de MANUAL_OVERRIDE ou nó atual do estado que não
 * existe na definition. */
export class WorkflowInvalidNodeError extends WorkflowError {
  constructor(
    message: string,
    public readonly nodeKey: string,
    code = "UNKNOWN_NODE",
  ) {
    super(message, code, 400, { nodeKey });
  }
}

export type SignalRejectionCode =
  | "INVALID_SIGNAL"
  | "NOT_ACCEPTED"
  | "INSTANCE_NOT_ACTIVE"
  | "INSTANCE_PAUSED"
  | "NOT_STARTED"
  | "ALREADY_STARTED"
  | "TASK_MISMATCH";

/** Sinal mal formado (400) ou que o estado atual não aceita (409). */
export class WorkflowSignalNotAcceptedError extends WorkflowError {
  constructor(
    code: SignalRejectionCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message, code, code === "INVALID_SIGNAL" ? 400 : 409, details);
  }
}

export type DecisionOptionErrorCode =
  | "DECISION_NOT_CURRENT"
  | "UNKNOWN_OPTION"
  | "OTHER_TEXT_REQUIRED";

export class WorkflowDecisionOptionError extends WorkflowError {
  constructor(
    code: DecisionOptionErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message, code, code === "DECISION_NOT_CURRENT" ? 409 : 400, details);
  }
}

/** Cadeia de nós AUTO passou do limite de uma única chamada de decide(). */
export class WorkflowAutoLoopError extends WorkflowError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "AUTO_LOOP", 422, details);
  }
}

/** Preparação (Rodada 2B): estado lido ficou desatualizado — lockVersion
 * divergente na escrita. O motor não acessa banco; só expõe o tipo. */
export class WorkflowConcurrencyError extends WorkflowError {
  constructor(
    message = "O caso foi alterado por outra operação. Recarregue e tente de novo.",
  ) {
    super(message, "STALE_STATE", 409);
  }
}
