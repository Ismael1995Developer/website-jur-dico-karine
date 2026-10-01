/**
 * Registry kind → handler. Por padrão só existem os handlers do domínio de
 * workflow (SPAWN_SUBFLOW / CANCEL_SUBFLOW). Os efeitos de outros módulos
 * (tarefa, prazo, audiência, lembrete, status do processo) ganham handler
 * real na Rodada 4; até lá, pedi-los sem handler registrado é ERRO — o
 * runtime nunca finge que executou.
 */
import type { EffectKind } from "../engine/types";
import { cancelSubflowHandler, spawnSubflowHandler } from "./subflow";
import type { EffectHandlerRegistry } from "./types";

export const WORKFLOW_DOMAIN_HANDLERS: EffectHandlerRegistry = Object.freeze({
  SPAWN_SUBFLOW: spawnSubflowHandler,
  CANCEL_SUBFLOW: cancelSubflowHandler,
});

/** Efeitos cujo handler real chega com a integração dos módulos (Rodada 4). */
export const PENDING_INTEGRATION_EFFECTS: readonly EffectKind[] = [
  "CREATE_TASK",
  "COMPLETE_TASK",
  "CREATE_DEADLINE",
  "CREATE_HEARING",
  "CREATE_REMINDER",
  "SET_PROCESS_STATUS",
];

/** Handlers do domínio + extras (os extras vencem em caso de mesmo kind). */
export function createEffectRegistry(
  extra: EffectHandlerRegistry = {},
): EffectHandlerRegistry {
  return Object.freeze({ ...WORKFLOW_DOMAIN_HANDLERS, ...extra });
}
