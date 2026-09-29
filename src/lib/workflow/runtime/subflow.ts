/**
 * Handlers do PRÓPRIO domínio de workflow — os únicos reais nesta rodada.
 *
 * Vínculo pai → filho sem FK nova: o ledger do pai. O SPAWN_SUBFLOW fica em
 * WorkflowEffect com effectKey = spawnRef e targetType/targetId = filho;
 * CANCEL_SUBFLOW { spawnRef } resolve o filho por essa linha.
 */
import type { WorkflowInstance } from "@prisma/client";
import { WorkflowRuntimeError } from "./errors";
import { resolveSubflowDefinition } from "./definitions";
import type { EffectHandler, Tx } from "./types";

export const WORKFLOW_INSTANCE_TARGET = "WORKFLOW_INSTANCE";
/** Status que ainda andam — cancelar só mexe nestes. */
const LIVE_STATUSES = ["ACTIVE", "PAUSED"];
export const CANCELED_BY_PARENT = "CANCELED_BY_PARENT";

/**
 * Próximo `sequence` entre irmãos (pai + subflowKey). Não dá para derivar
 * do spawnRef/visita: dois nós SUBFLOW podem ter o mesmo subflowKey, e
 * SPAWN_SUBFLOW declarado ("dispara e segue") pode abrir várias perícias ao
 * mesmo tempo. MAX + 1 é seguro porque todo spawn roda na transação que já
 * travou a linha do pai — o CAS de lockVersion (dispatch) ou o INSERT do
 * próprio pai (start) —, então dois spawns do mesmo pai nunca correm juntos.
 * O UNIQUE [parentInstanceId, subflowKey, sequence] segue como garantia
 * final (violação = erro + rollback, nunca sobrescrita).
 */
export async function nextSubflowSequence(
  tx: Tx,
  parentInstanceId: number,
  subflowKey: string,
): Promise<number> {
  const { _max } = await tx.workflowInstance.aggregate({
    where: { parentInstanceId, subflowKey },
    _max: { sequence: true },
  });
  return (_max.sequence ?? 0) + 1;
}

export const spawnSubflowHandler: EffectHandler<"SPAWN_SUBFLOW"> = {
  kind: "SPAWN_SUBFLOW",
  async execute(tx, context, effect) {
    const definition = await resolveSubflowDefinition(
      tx,
      effect.params.definitionKey,
      context.definition.version,
    );
    const child = await context.services.spawnChild({
      definition,
      subflowKey: effect.params.subflowKey,
      spawnRef: effect.params.spawnRef,
    });
    return { targetType: WORKFLOW_INSTANCE_TARGET, targetId: child.id };
  },
};

/**
 * Cancela a instância e, recursivamente, todos os descendentes ainda vivos
 * (nenhum fica órfão). Nada é apagado: status CANCELED + closedAt/
 * closeReason/closeNote, e lockVersion +1 (um dispatch concorrente no filho
 * perde o CAS). Instância já terminal = no-op (idempotente) — e seus
 * descendentes não são tocados (um "dispara e segue" de filho encerrado
 * normalmente segue vivo, por design).
 */
export async function cancelInstanceTree(
  tx: Tx,
  instanceId: number,
  meta: { now: Date; actorId: number | null; note: string },
): Promise<number[]> {
  const { count } = await tx.workflowInstance.updateMany({
    where: { id: instanceId, status: { in: LIVE_STATUSES } },
    data: {
      status: "CANCELED",
      closedAt: meta.now,
      closedById: meta.actorId,
      closeReason: CANCELED_BY_PARENT,
      closeNote: meta.note,
      lockVersion: { increment: 1 },
    },
  });
  if (count === 0) return [];

  const canceled = [instanceId];
  const children = await tx.workflowInstance.findMany({
    where: { parentInstanceId: instanceId, status: { in: LIVE_STATUSES } },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  for (const child of children) {
    canceled.push(
      ...(await cancelInstanceTree(tx, child.id, {
        ...meta,
        note: `Cancelado junto com o caso pai #${instanceId}.`,
      })),
    );
  }
  return canceled;
}

export const cancelSubflowHandler: EffectHandler<"CANCEL_SUBFLOW"> = {
  kind: "CANCEL_SUBFLOW",
  async execute(tx, context, effect) {
    const { spawnRef } = effect.params;
    const spawn = await tx.workflowEffect.findUnique({
      where: {
        instanceId_effectKey: {
          instanceId: context.instance.id,
          effectKey: spawnRef,
        },
      },
    });
    const child: WorkflowInstance | null =
      spawn?.kind === "SPAWN_SUBFLOW" &&
      spawn.targetType === WORKFLOW_INSTANCE_TARGET &&
      spawn.targetId !== null
        ? await tx.workflowInstance.findUnique({
            where: { id: spawn.targetId },
          })
        : null;
    if (!child || child.parentInstanceId !== context.instance.id) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `CANCEL_SUBFLOW "${spawnRef}": o ledger do caso #${context.instance.id} não aponta um subfluxo filho válido.`,
        { instanceId: context.instance.id, spawnRef },
      );
    }
    await cancelInstanceTree(tx, child.id, {
      now: context.now,
      actorId: context.actorId,
      note: `Subfluxo cancelado: o caso pai #${context.instance.id} abandonou "${spawnRef}".`,
    });
    return { targetType: WORKFLOW_INSTANCE_TARGET, targetId: child.id };
  },
};
