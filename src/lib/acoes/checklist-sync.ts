/**
 * Atualização INCREMENTAL do checklist de uma ação (LegalActionChecklistItem).
 *
 * Antes: todo salvamento fazia `deleteMany` + `createMany` — cada item perdia
 * o id a cada edição (e um PATCH sem checklist apagava tudo). Agora:
 *
 * 1. item com `id` existente é atualizado NA MESMA linha (só se mudou algo);
 * 2. item sem `id` é criado — exceto em payloads antigos sem ids, onde é
 *    casado por título com um item ativo ainda não referenciado (assim um
 *    cliente/aba antiga que reenvia a lista sem ids não duplica nada);
 * 3. remoção só por `removedIds` explícito, e LÓGICA: a linha fica no banco
 *    com removedAt/removedById (histórico), preservando a conclusão
 *    anterior. Item ausente da lista é mantido (vai para o fim), nunca
 *    removido em silêncio;
 * 4. item removido não "ressuscita": o sync nunca limpa removedAt, não o
 *    usa no casamento por título, e recusa um payload que o referencie;
 * 5. `completed` false → true preenche completedAt/completedById; true →
 *    false limpa os dois;
 * 6. salvar de novo a mesma lista não gera nenhuma escrita.
 *
 * `planChecklistSync` é puro (decide o que mudar); `syncLegalActionChecklist`
 * só aplica o plano no cliente/transação recebido.
 */

import type { Prisma } from "@prisma/client";

export interface ChecklistItemInput {
  id?: number;
  title: string;
  completed: boolean;
  required?: boolean;
}

export interface ExistingChecklistItem {
  id: number;
  title: string;
  completed: boolean;
  required: boolean;
  position: number;
  /** Não nulo = removido (logicamente). */
  removedAt: Date | null;
}

export interface ChecklistItemChanges {
  title?: string;
  completed?: boolean;
  required?: boolean;
  position?: number;
  completedAt?: Date | null;
  completedById?: number | null;
}

export interface ChecklistItemCreate {
  title: string;
  completed: boolean;
  required?: boolean;
  position: number;
  completedAt: Date | null;
  completedById: number | null;
}

export interface ChecklistSyncPlan {
  creates: ChecklistItemCreate[];
  updates: { id: number; data: ChecklistItemChanges }[];
  /** Itens ATIVOS a marcar como removidos (removedAt/removedById). */
  removeIds: number[];
}

/** Payload inconsistente com o que está salvo — `handleApiError` → 400. */
export class ChecklistSyncError extends Error {
  status = 400;
}

/** Filtro das listas operacionais: item removido fica só no histórico. */
export const ACTIVE_CHECKLIST_ITEM = {
  removedAt: null,
} satisfies Prisma.LegalActionChecklistItemWhereInput;

function completionFields(
  completed: boolean,
  actorId: number | null,
  now: Date,
): Pick<ChecklistItemCreate, "completedAt" | "completedById"> {
  return completed
    ? { completedAt: now, completedById: actorId }
    : { completedAt: null, completedById: null };
}

function diffItem(
  current: ExistingChecklistItem,
  next: ChecklistItemInput,
  position: number,
  actorId: number | null,
  now: Date,
): ChecklistItemChanges | null {
  const data: ChecklistItemChanges = {};
  if (next.title !== current.title) data.title = next.title;
  if (next.required !== undefined && next.required !== current.required) {
    data.required = next.required;
  }
  if (position !== current.position) data.position = position;
  if (next.completed !== current.completed) {
    data.completed = next.completed;
    Object.assign(data, completionFields(next.completed, actorId, now));
  }
  return Object.keys(data).length > 0 ? data : null;
}

/**
 * `existing` precisa vir ordenado por (position, id) e conter SÓ os itens da
 * ação — inclusive os já removidos, para que o plano saiba que eles existem
 * e nunca os trate como "desconhecidos" nem os recrie.
 */
export function planChecklistSync(
  existing: ExistingChecklistItem[],
  incoming: ChecklistItemInput[],
  removedIds: number[],
  actorId: number | null,
  now: Date = new Date(),
): ChecklistSyncPlan {
  const byId = new Map(existing.map((item) => [item.id, item]));
  const active = existing.filter((item) => item.removedAt === null);
  const isActive = (id: number) => byId.get(id)?.removedAt === null;
  // Só itens ativos são removidos; id já removido (ex.: duplo clique) ou
  // inexistente é ignorado — idempotente, sem mexer no removedAt original.
  const removed = new Set(removedIds.filter(isActive));

  const referenced = new Set<number>();
  for (const item of incoming) {
    if (item.id === undefined) continue;
    const current = byId.get(item.id);
    if (!current) {
      throw new ChecklistSyncError(
        "Item do checklist não encontrado nesta ação. Recarregue a página e tente de novo.",
      );
    }
    if (current.removedAt !== null) {
      throw new ChecklistSyncError(
        "Um item do checklist já foi removido. Recarregue a página e tente de novo.",
      );
    }
    if (referenced.has(item.id)) {
      throw new ChecklistSyncError("Item do checklist repetido.");
    }
    if (removed.has(item.id)) {
      throw new ChecklistSyncError(
        "Item do checklist marcado ao mesmo tempo para manter e para remover.",
      );
    }
    referenced.add(item.id);
  }

  // Payload antigo (sem ids): casa por título com item ATIVO ainda livre —
  // nunca com um removido (não ressuscita).
  const matched = new Set<number>();
  const resolved = incoming.map((item) => {
    if (item.id !== undefined) return item;
    const match = active.find(
      (candidate) =>
        candidate.title === item.title &&
        !referenced.has(candidate.id) &&
        !removed.has(candidate.id) &&
        !matched.has(candidate.id),
    );
    if (!match) return item;
    matched.add(match.id);
    return { ...item, id: match.id };
  });

  const plan: ChecklistSyncPlan = {
    creates: [],
    updates: [],
    removeIds: [...removed],
  };

  const kept = new Set<number>();
  resolved.forEach((item, position) => {
    if (item.id === undefined) {
      plan.creates.push({
        title: item.title,
        completed: item.completed,
        ...(item.required !== undefined && { required: item.required }),
        position,
        ...completionFields(item.completed, actorId, now),
      });
      return;
    }
    kept.add(item.id);
    const data = diffItem(byId.get(item.id)!, item, position, actorId, now);
    if (data) plan.updates.push({ id: item.id, data });
  });

  // Itens ativos não mencionados continuam existindo, depois dos enviados.
  // Removidos (antes ou agora) saem da numeração operacional e mantêm a
  // posição que tinham.
  let nextPosition = resolved.length;
  for (const item of active) {
    if (kept.has(item.id) || removed.has(item.id)) continue;
    const position = nextPosition++;
    if (item.position !== position) {
      plan.updates.push({ id: item.id, data: { position } });
    }
  }

  return plan;
}

type ChecklistDb = Pick<Prisma.TransactionClient, "legalActionChecklistItem">;

/** Checagem opcional do plano ANTES de qualquer escrita (ex.: tarefa do
 * workflow não pode perder item obrigatório). Lança para recusar. */
export type ChecklistPlanGuard = (
  plan: ChecklistSyncPlan,
  existing: readonly ExistingChecklistItem[],
) => void;

/** Aplica o plano no `db` recebido (normalmente a transação de
 * updateLegalAction). Nunca apaga linha: remoção é `removedAt`/`removedById`. */
export async function syncLegalActionChecklist(
  db: ChecklistDb,
  actionId: number,
  incoming: ChecklistItemInput[],
  removedIds: number[],
  actorId: number | null,
  now: Date = new Date(),
  guard?: ChecklistPlanGuard,
): Promise<ChecklistSyncPlan> {
  const existing = await db.legalActionChecklistItem.findMany({
    where: { actionId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      completed: true,
      required: true,
      position: true,
      removedAt: true,
    },
  });
  const plan = planChecklistSync(existing, incoming, removedIds, actorId, now);
  guard?.(plan, existing);

  if (plan.removeIds.length > 0) {
    await db.legalActionChecklistItem.updateMany({
      // `removedAt: null` de novo aqui: mesmo sob corrida, nunca sobrescreve
      // a data/autor de uma remoção anterior.
      where: { actionId, id: { in: plan.removeIds }, ...ACTIVE_CHECKLIST_ITEM },
      data: { removedAt: now, removedById: actorId },
    });
  }
  for (const { id, data } of plan.updates) {
    await db.legalActionChecklistItem.update({ where: { id }, data });
  }
  if (plan.creates.length > 0) {
    await db.legalActionChecklistItem.createMany({
      data: plan.creates.map((item) => ({ ...item, actionId })),
    });
  }
  return plan;
}
