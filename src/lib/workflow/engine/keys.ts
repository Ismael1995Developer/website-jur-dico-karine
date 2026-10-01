/**
 * Construtores de chaves DETERMINÍSTICAS do motor — mesmos dados ⇒ mesma
 * chave, sempre (nada de UUID/aleatório aqui).
 *
 * - signalKey: idempotência da transição (UNIQUE [instanceId, signalKey] em
 *   WorkflowTransition). Montado pelas bordas com os ids que elas conhecem;
 *   o `requestKey` vindo da UI continua sendo responsabilidade delas.
 * - effectKey: idempotência do efeito (UNIQUE [instanceId, effectKey] em
 *   WorkflowEffect). Gerado pelo próprio motor.
 * - taskRef/spawnRef: identificam a tarefa/subfluxo pedido numa VISITA do
 *   nó. São o effectKey do CREATE_TASK/SPAWN_SUBFLOW e voltam no sinal de
 *   conclusão, para o motor saber que é a conclusão certa.
 */

function part(value: string | number, name: string): string {
  const text = String(value);
  if (text.length === 0) {
    throw new TypeError(`workflowKeys: "${name}" não pode ser vazio.`);
  }
  return text;
}

function positive(value: number, name: string): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new TypeError(
      `workflowKeys: "${name}" precisa ser inteiro positivo.`,
    );
  }
  return value;
}

export const workflowKeys = {
  // ---- signalKey (bordas) ----
  start: () => "start",
  taskCompleted: (taskId: number) => `task:${positive(taskId, "taskId")}:done`,
  decision: (nodeKey: string, visit: number) =>
    `decision:${part(nodeKey, "nodeKey")}:${positive(visit, "visit")}`,
  judicialEvent: (eventId: number) => `event:${positive(eventId, "eventId")}`,
  domainEvent: (type: string, entityId: string | number) =>
    `domain:${part(type, "type")}:${part(entityId, "entityId")}`,
  globalAction: (action: string, requestKey: string) =>
    `global:${part(action, "action")}:${part(requestKey, "requestKey")}`,
  manualOverride: (requestKey: string) =>
    `override:${part(requestKey, "requestKey")}`,
  subflowEnded: (childInstanceId: number) =>
    `subflow-ended:${positive(childInstanceId, "childInstanceId")}`,

  // ---- gerados pelo motor ----
  /** Passo AUTO derivado do sinal que disparou a cadeia. */
  autoStep: (signalKey: string, index: number) =>
    `${part(signalKey, "signalKey")}#auto:${positive(index, "index")}`,
  taskRef: (nodeKey: string, visit: number) =>
    `task:${part(nodeKey, "nodeKey")}:${positive(visit, "visit")}`,
  completeTask: (taskRef: string) => `${part(taskRef, "taskRef")}:complete`,
  spawnRef: (nodeKey: string, visit: number) =>
    `subflow:${part(nodeKey, "nodeKey")}:${positive(visit, "visit")}`,
  cancelSubflow: (spawnRef: string) => `${part(spawnRef, "spawnRef")}:cancel`,
  /** Efeito declarado em `onEnter` de um nó, por visita. */
  enterEffect: (nodeKey: string, visit: number, key: string) =>
    `enter:${part(nodeKey, "nodeKey")}:${positive(visit, "visit")}:${part(key, "key")}`,
  /** Efeito declarado numa transição/opção/global, por sinal. */
  transitionEffect: (signalKey: string, key: string) =>
    `on:${part(signalKey, "signalKey")}:${part(key, "key")}`,
} as const;
