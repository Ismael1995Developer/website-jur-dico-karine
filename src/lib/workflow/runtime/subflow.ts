/**
 * Handlers do PRÓPRIO domínio de workflow — os únicos reais nesta rodada.
 *
 * Vínculo pai → filho sem FK nova: o ledger do pai. O SPAWN_SUBFLOW fica em
 * WorkflowEffect com effectKey = spawnRef e targetType/targetId = filho;
 * CANCEL_SUBFLOW { spawnRef } resolve o filho por essa linha.
 */
import type { WorkflowInstance } from "@prisma/client";
import type { DecisionResult } from "../engine/types";
import { WorkflowRuntimeError } from "./errors";
import { resolveSubflowDefinition } from "./definitions";
import { MAX_TREE_DEPTH } from "./state-loader";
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
      context: effect.params.context,
    });
    return { targetType: WORKFLOW_INSTANCE_TARGET, targetId: child.id };
  },
};

interface CancelMeta {
  now: Date;
  actorId: number | null;
  note: string;
}

/** Cancelamento nunca apaga: status CANCELED + closedAt/closeReason/
 * closeNote, e lockVersion +1 (um dispatch concorrente perde o CAS). */
const canceledByParent = (meta: CancelMeta) => ({
  status: "CANCELED",
  closedAt: meta.now,
  closedById: meta.actorId,
  closeReason: CANCELED_BY_PARENT,
  closeNote: meta.note,
  lockVersion: { increment: 1 },
});

/**
 * Cancela a instância e, recursivamente, todos os descendentes ainda vivos
 * (nenhum fica órfão). Instância já terminal = no-op (idempotente) — e seus
 * descendentes não são tocados (um "dispara e segue" de filho encerrado
 * normalmente segue vivo, por design; quem o encerra é o fim do caso raiz —
 * ver cancelLiveDescendants).
 */
export async function cancelInstanceTree(
  tx: Tx,
  instanceId: number,
  meta: CancelMeta,
): Promise<number[]> {
  const { count } = await tx.workflowInstance.updateMany({
    where: { id: instanceId, status: { in: LIVE_STATUSES } },
    data: canceledByParent(meta),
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

/**
 * Fim do CASO: cancela TODO descendente ainda vivo da raiz — "dispara e
 * segue" incluído, e também os pendurados em filhos já encerrados (um neto
 * vivo sob um filho CLOSED não fica órfão). Percorre a árvore inteira em
 * largura, da raiz para as folhas (a mesma ordem de trava do dispatch), com
 * um UPDATE por nível restrito a ACTIVE/PAUSED: instância terminal nunca é
 * alterada. Não passa por decide(), então nenhum SUBFLOW_ENDED nasce daqui
 * — cancelamento não é conclusão normal.
 */
export async function cancelLiveDescendants(
  tx: Tx,
  rootInstanceId: number,
  meta: CancelMeta,
): Promise<number[]> {
  const canceled: number[] = [];
  let level = [rootInstanceId];
  for (let depth = 1; level.length > 0; depth++) {
    if (depth > MAX_TREE_DEPTH) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `Árvore de subfluxos do caso #${rootInstanceId} passa de ${MAX_TREE_DEPTH} níveis (ciclo?).`,
        { instanceId: rootInstanceId },
      );
    }
    const children = await tx.workflowInstance.findMany({
      where: { parentInstanceId: { in: level } },
      select: { id: true, status: true },
      orderBy: { id: "asc" },
    });
    const live = children
      .filter((child) => LIVE_STATUSES.includes(child.status))
      .map((child) => child.id);
    if (live.length > 0) {
      await tx.workflowInstance.updateMany({
        where: { id: { in: live }, status: { in: LIVE_STATUSES } },
        data: canceledByParent(meta),
      });
      canceled.push(...live);
    }
    level = children.map((child) => child.id);
  }
  return canceled;
}

/**
 * Se `decision` levou a instância RAIZ a END (CLOSED), cancela os
 * descendentes vivos — na mesma transação, depois dos efeitos do passo que
 * encerrou (inclusive um CANCEL_SUBFLOW do subfluxo aguardado). Uma falha
 * aqui desfaz também o encerramento da raiz: nunca fica raiz CLOSED com
 * filho ACTIVE. Subfluxo que chega a END não cancela nada (só a raiz).
 */
export async function cancelDescendantsOfClosedRoot(
  tx: Tx,
  args: {
    instance: WorkflowInstance;
    decision: DecisionResult;
    now: Date;
    actorId: number | null;
  },
): Promise<number[]> {
  const { instance, decision } = args;
  if (decision.status !== "CLOSED" || instance.parentInstanceId !== null) {
    return [];
  }
  const reason = decision.closeReason ? ` (${decision.closeReason})` : "";
  return cancelLiveDescendants(tx, instance.id, {
    now: args.now,
    actorId: args.actorId,
    note: `Cancelado: o caso raiz #${instance.id} foi encerrado${reason}.`,
  });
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
