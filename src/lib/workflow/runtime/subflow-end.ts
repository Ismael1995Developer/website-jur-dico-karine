/**
 * SUBFLOW_ENDED automático — a conclusão NORMAL de um subfluxo é entregue ao
 * pai pelo PRÓPRIO runtime, na mesma transação: nenhum chamador precisa
 * lembrar de enviar o sinal.
 *
 * - Registro: o passo que leva uma instância FILHA a um nó END (status
 *   CLOSED) — num dispatch ou num START cuja cadeia AUTO já termina em END —
 *   enfileira a conclusão em `runtime.subflowEnds` (`queueSubflowEnd`).
 * - Entrega: `drainSubflowEnds` (dispatch.ts), só depois que a operação
 *   corrente executou TODOS os seus efeitos. FIFO e iterativa (sem
 *   recursão), com teto de MAX_SUBFLOW_END_PROPAGATIONS por operação. Se o
 *   pai também chega a END, ele entra na mesma fila ⇒ neto → filho → raiz
 *   numa só transação, sem broker/outbox.
 * - Vínculo: o SPAWN_SUBFLOW do ledger do PAI cujo alvo é a filha (o
 *   effectKey dessa linha é o spawnRef). Ausente ou duplicado ⇒
 *   STATE_INCONSISTENT (rollback de tudo, inclusive o END da filha).
 * - signalKey: `subflow-ended:{filha}:{transição terminal}` — determinística
 *   e presa à conclusão concreta. A mesma conclusão nunca move o pai duas
 *   vezes: com a chave já registrada nele ⇒ ALREADY_APPLIED; pai que já
 *   saiu do nó SUBFLOW ⇒ NOT_ACCEPTED, nada gravado.
 * - Sinal INTERNO: só esta entrega produz SUBFLOW_ENDED. O dispatch público
 *   (`dispatchWorkflow`) recusa o sinal vindo de fora (INTERNAL_SIGNAL_ONLY);
 *   a entrega usa o núcleo interno, sem essa checagem.
 * - outcome: o `closeReason` do nó END em que a filha terminou, copiado sem
 *   interpretação. Quem dá sentido ao valor são as definitions (a filha
 *   declara o closeReason; o pai filtra `outcome` nas próprias transições
 *   SUBFLOW_ENDED) — o runtime não conhece nenhum resultado jurídico. END
 *   sem closeReason ⇒ sinal sem outcome (cai na transição sem filtro).
 * - Cancelamento NÃO é conclusão: CANCELED (CANCEL_SUBFLOW, cancelamento
 *   em árvore ou fim do caso raiz) não passa por decide() e nunca é
 *   enfileirado — quem cancelou já abandonou aquele trabalho.
 */
import type { WorkflowEffect, WorkflowInstance } from "@prisma/client";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignal } from "../engine/signals";
import type { DecisionResult } from "../engine/types";
import { WorkflowRuntimeError } from "./errors";
import { normalizeSignal } from "./signal-hash";
import { WORKFLOW_INSTANCE_TARGET } from "./subflow";
import type {
  PendingSubflowEnd,
  PersistedStep,
  RuntimeContext,
  Tx,
} from "./types";

/** Entregas por operação (cascata + subfluxos que já nascem encerrados).
 * Uma árvore real tem poucos níveis; passar disso é definition que se
 * realimenta — erro, nunca laço infinito. */
export const MAX_SUBFLOW_END_PROPAGATIONS = 32;

const LIVE_STATUSES: readonly string[] = ["ACTIVE", "PAUSED"];

export const subflowEndedSignalKey = (
  childInstanceId: number,
  terminalTransitionId: number,
) => `${workflowKeys.subflowEnded(childInstanceId)}:${terminalTransitionId}`;

/** Enfileira a conclusão se `decision` levou uma FILHA a END. */
export function queueSubflowEnd(
  runtime: RuntimeContext,
  args: {
    /** Linha lida ANTES da decisão (vínculo com o pai é imutável). */
    instance: WorkflowInstance;
    decision: DecisionResult;
    steps: readonly PersistedStep[];
    actorId: number | null;
  },
): void {
  const { instance, decision, steps } = args;
  if (decision.status !== "CLOSED" || instance.parentInstanceId === null) {
    return;
  }
  const terminal = steps.at(-1);
  if (!terminal || instance.subflowKey === null) {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Subfluxo #${instance.id} encerrou sem subflowKey ou sem transição terminal.`,
      { instanceId: instance.id },
    );
  }
  runtime.subflowEnds.push({
    childInstanceId: instance.id,
    parentInstanceId: instance.parentInstanceId,
    subflowKey: instance.subflowKey,
    closeReason: decision.closeReason,
    terminalTransitionId: terminal.transition.id,
    actorId: args.actorId,
  });
}

/** SPAWN_SUBFLOW do ledger do pai que criou a filha — exatamente um. */
export async function findSpawnOf(
  tx: Tx,
  pending: PendingSubflowEnd,
): Promise<WorkflowEffect> {
  const rows = await tx.workflowEffect.findMany({
    where: {
      instanceId: pending.parentInstanceId,
      kind: "SPAWN_SUBFLOW",
      targetType: WORKFLOW_INSTANCE_TARGET,
      targetId: pending.childInstanceId,
    },
    take: 2,
  });
  if (rows.length !== 1) {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Subfluxo #${pending.childInstanceId} terminou, mas o ledger do caso pai #${pending.parentInstanceId} ${rows.length === 0 ? "não tem" : "tem mais de um"} SPAWN_SUBFLOW apontando para ele.`,
      {
        parentInstanceId: pending.parentInstanceId,
        childInstanceId: pending.childInstanceId,
      },
    );
  }
  return rows[0];
}

export function subflowEndedSignal(
  pending: PendingSubflowEnd,
  spawnRef: string,
): WorkflowSignal {
  return normalizeSignal({
    type: "SUBFLOW_ENDED",
    signalKey: subflowEndedSignalKey(
      pending.childInstanceId,
      pending.terminalTransitionId,
    ),
    subflowKey: pending.subflowKey,
    spawnRef,
    ...(pending.closeReason !== null && { outcome: pending.closeReason }),
    childInstanceId: pending.childInstanceId,
    source: "SYSTEM",
    actorId: pending.actorId,
  });
}

/**
 * O pai está PARADO esperando exatamente esta filha: nó SUBFLOW atual cuja
 * visita gerou este spawnRef. Nesse caso a conclusão PRECISA ser aceita — se
 * o motor rejeitar, é erro (rollback), nunca um pai esperando para sempre.
 */
export function isAwaitedBy(parent: WorkflowInstance, spawnRef: string) {
  return (
    LIVE_STATUSES.includes(parent.status) &&
    spawnRef === workflowKeys.spawnRef(parent.currentNodeKey, parent.nodeVisit)
  );
}
