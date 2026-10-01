/**
 * Avaliação SEM persistir: "este sinal seria aceito por esta instância?".
 * Usada na seleção de destino de um JudicialEvent — só o motor puro roda,
 * nada é gravado.
 *
 * Rejeição de sinal (WorkflowSignalNotAcceptedError: não aceito, caso
 * suspenso, encerrado...) é resposta NORMAL da avaliação — vira revisão
 * humana, nunca erro 500. Qualquer outro erro (definition inválida, estado
 * corrompido, laço AUTO, banco) é problema real e sobe (rollback).
 */
import type { CompiledWorkflowDefinition } from "../definition/compile";
import { decide } from "../engine/decide";
import { WorkflowSignalNotAcceptedError } from "../engine/errors";
import type { WorkflowSignal } from "../engine/signals";
import type { WorkflowState } from "../engine/types";

export type Evaluation =
  | { accepted: true; toNodeKey: string }
  | { accepted: false; code: string; message: string };

/** Rejeição esperada → Evaluation; qualquer outro erro é relançado. */
export function classifyEvaluationError(error: unknown): Evaluation {
  if (error instanceof WorkflowSignalNotAcceptedError) {
    return { accepted: false, code: error.code, message: error.message };
  }
  throw error;
}

export function evaluateSignal(args: {
  definition: CompiledWorkflowDefinition;
  state: WorkflowState;
  signal: WorkflowSignal;
  now: Date;
}): Evaluation {
  try {
    const result = decide(args);
    return { accepted: true, toNodeKey: result.toNodeKey };
  } catch (error) {
    return classifyEvaluationError(error);
  }
}
