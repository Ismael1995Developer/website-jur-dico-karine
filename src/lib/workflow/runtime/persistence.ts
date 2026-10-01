/**
 * Escrita do resultado do motor: estado da instância (com CAS de
 * lockVersion) e uma WorkflowTransition por TransitionStep.
 */
import type { Prisma, WorkflowTransition } from "@prisma/client";
import { WorkflowConcurrencyError } from "../engine/errors";
import type { WorkflowSignal } from "../engine/signals";
import type { DecisionResult } from "../engine/types";
import { buildTransitionPayload } from "./metadata";
import type { PersistedStep, Tx } from "./types";

/**
 * Estado que o DecisionResult manda gravar. `nodeEnteredAt` só muda quando o
 * caso realmente entrou num nó (null em SUSPEND/RESUME = manter o do banco).
 * Encerramento (END) registra closedAt/closedById/closeReason.
 */
export function instanceStateData(
  decision: DecisionResult,
  meta: { now: Date; actorId: number | null },
) {
  return {
    status: decision.status,
    currentNodeKey: decision.toNodeKey,
    boardColumn: decision.boardColumn,
    nodeVisit: decision.nodeVisit,
    context: decision.context as Prisma.InputJsonObject,
    lockVersion: decision.lockVersion,
    ...(decision.nodeEnteredAt !== null && {
      nodeEnteredAt: new Date(decision.nodeEnteredAt),
    }),
    ...(decision.status === "CLOSED" && {
      closedAt: meta.now,
      closedById: meta.actorId,
      closeReason: decision.closeReason,
    }),
  };
}

/**
 * CAS: grava o novo estado SÓ se lockVersion ainda é o lido. Em PostgreSQL
 * (READ COMMITTED), uma escrita concorrente na mesma linha faz este UPDATE
 * esperar o commit da outra e reavaliar o WHERE — `count = 0` = alguém
 * mudou o caso ⇒ WorkflowConcurrencyError. Roda ANTES de gravar histórico e
 * efeitos; a linha fica travada até o fim da transação (o que também
 * serializa os spawns de subfluxo deste pai — ver subflow.ts).
 */
export async function compareAndSwapInstance(
  tx: Tx,
  instanceId: number,
  readLockVersion: number,
  data: ReturnType<typeof instanceStateData>,
): Promise<void> {
  const { count } = await tx.workflowInstance.updateMany({
    where: { id: instanceId, lockVersion: readLockVersion },
    data,
  });
  if (count === 0) {
    throw new WorkflowConcurrencyError();
  }
}

/**
 * Uma WorkflowTransition por passo, em ordem: inserts sequenciais ⇒ id
 * crescente na ordem dos passos (vários passos podem ter o mesmo
 * createdAt; a ordem canônica é id + `stepIndex` do metadado).
 */
export async function persistSteps(
  tx: Tx,
  args: {
    instanceId: number;
    decision: DecisionResult;
    rootSignal: WorkflowSignal;
    signalHash: string;
    definitionId: number;
    judicialEventId?: number | null;
    /** Só no START de caso raiz (idempotência — ver start.ts). */
    startRequestHash?: string | null;
  },
): Promise<PersistedStep[]> {
  const persisted: PersistedStep[] = [];
  for (const step of args.decision.steps) {
    const judicialEventId =
      step.index === 0 ? (args.judicialEventId ?? null) : null;
    const transition: WorkflowTransition = await tx.workflowTransition.create({
      data: {
        instanceId: args.instanceId,
        signalType: step.signalType,
        signalKey: step.signalKey,
        fromNodeKey: step.fromNodeKey,
        toNodeKey: step.toNodeKey,
        optionKey: step.optionKey,
        otherText: step.otherText,
        note: step.note,
        payload: buildTransitionPayload({
          step,
          rootSignal: args.rootSignal,
          signalHash: args.signalHash,
          definitionId: args.definitionId,
          judicialEventId,
          startRequestHash: args.startRequestHash,
        }),
        judicialEventId,
        actorId: step.actorId,
        source: step.source,
      },
    });
    persisted.push({ step, transition });
  }
  return persisted;
}
