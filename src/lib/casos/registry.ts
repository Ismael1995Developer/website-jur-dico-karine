/**
 * Registry de handlers da CAMADA DE CASOS: os do domínio de workflow
 * (SPAWN_SUBFLOW, CANCEL_SUBFLOW) + tarefas reais + SET_PROCESS_STATUS
 * limitado. Toda operação da camada de casos roda com ele — nenhuma função
 * pública daqui aceita outro registry, então nenhum caminho da aplicação
 * "esquece" os handlers reais. O runtime genérico continua sem conhecer
 * src/lib/casos (o default dele segue só com SPAWN/CANCEL).
 *
 * CREATE_DEADLINE, CREATE_HEARING e CREATE_REMINDER seguem sem handler de
 * propósito (Rodada 4B+): pedi-los é erro explícito, nunca efeito ignorado.
 */
import {
  createEffectRegistry,
  type EffectHandlerRegistry,
  type RuntimeOptions,
} from "@/lib/workflow/runtime";
import {
  completeTaskHandler,
  createTaskHandler,
  setProcessStatusHandler,
} from "./task-effects";

export const CASE_EFFECT_HANDLERS: EffectHandlerRegistry = createEffectRegistry(
  {
    CREATE_TASK: createTaskHandler,
    COMPLETE_TASK: completeTaskHandler,
    SET_PROCESS_STATUS: setProcessStatusHandler,
  },
);

/** Opções de runtime de toda operação de caso (só o relógio é injetável). */
export function caseRuntimeOptions(now?: Date): RuntimeOptions {
  return { handlers: CASE_EFFECT_HANDLERS, ...(now && { now }) };
}
