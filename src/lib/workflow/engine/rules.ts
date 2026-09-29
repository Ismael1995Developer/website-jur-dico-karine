/**
 * Regras que o graph-validator (ao publicar) e `decide()` (em runtime)
 * precisam aplicar exatamente igual — uma fonte só, para que uma definition
 * aceita na publicação nunca falhe no runtime por divergência de regra.
 */
import type { GlobalTransitionDef } from "../definition/schema";
import type { LifecycleAction } from "../definition/types";
import type { SignalType } from "./signals";
import type { InstanceStatus } from "./types";

/**
 * Máximo de nós AUTO seguidos numa única chamada de `decide()`. O
 * graph-validator rejeita definition cuja cadeia AUTO possa passar disso
 * (AUTO_CHAIN_TOO_LONG) ou que tenha ciclo só de AUTO (AUTO_CYCLE); o runtime
 * mantém o mesmo limite como defesa extra — passou disso é erro, nunca laço
 * infinito.
 */
export const MAX_AUTO_STEPS = 20;

/** Status em que o caso fica depois de cada ação de lifecycle. */
export const LIFECYCLE_TARGET_STATUS: Readonly<
  Record<LifecycleAction, InstanceStatus>
> = {
  SUSPEND: "PAUSED",
  RESUME: "ACTIVE",
};

/**
 * Sinais que um caso PAUSED ainda recebe: só GLOBAL_ACTION (RESUME ou
 * encerramento `allowWhenPaused`). Caso suspenso fica congelado no nó —
 * todo o resto (TASK_COMPLETED, DECISION_ANSWERED, JUDICIAL_EVENT,
 * DOMAIN_EVENT, SUBFLOW_ENDED, START e também MANUAL_OVERRIDE) é rejeitado
 * sem mover o caso. Override em PAUSED exigiria decidir o que fazer com os
 * efeitos de entrada do novo nó; na v1, retome antes de corrigir.
 */
export const PAUSED_ACCEPTED_SIGNALS: ReadonlySet<SignalType> = new Set([
  "GLOBAL_ACTION",
]);

/** Status do caso em que a transição global pode disparar. */
export function globalActiveStatuses(
  global: Pick<GlobalTransitionDef, "lifecycle" | "allowWhenPaused">,
): readonly InstanceStatus[] {
  if (global.lifecycle === "SUSPEND") return ["ACTIVE"];
  if (global.lifecycle === "RESUME") return ["PAUSED"];
  return global.allowWhenPaused ? ["ACTIVE", "PAUSED"] : ["ACTIVE"];
}
