import type { LegalActionStage, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import {
  PROTECTED_ACTION_STAGE_KEYS,
  TERMINAL_ACTION_STAGE_KEYS,
} from "./constants";
import type {
  LegalActionStageCreateInput,
  LegalActionStageUpdateInput,
} from "./validation";
import type { LegalActionStageDTO } from "./types";
import { getGeneralPipelineId } from "./pipelines";

/**
 * Gestão das etapas (colunas) do Kanban de ações. Etapa nunca é apagada do
 * banco: "excluir" = desativar (`active: false`), porque o histórico de
 * movimentação referencia a etapa com `onDelete: Restrict`. Toda ação da
 * etapa precisa ser transferida antes — uma etapa inativa some do quadro e
 * levaria as ações junto, sem aviso.
 *
 * Pipelines: toda operação vale DENTRO de um pipeline (nome único, key única,
 * ordem e transferência por pipeline). Sem `pipelineId` explícito, o Geral —
 * compatível com os chamadores de antes dos pipelines.
 */

/** Erro de domínio com status HTTP — `handleApiError` repassa `status` e
 * `payload`. */
export class ActionStageError extends Error {
  constructor(
    message: string,
    public status = 400,
    public payload?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const PROTECTED_KEYS: readonly string[] = PROTECTED_ACTION_STAGE_KEYS;
const TERMINAL_KEYS: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;
const SORT_STEP = 10;

export function isProtectedStageKey(key: string): boolean {
  return PROTECTED_KEYS.includes(key);
}

/** Quem pode criar, editar, reordenar e excluir etapas — o mesmo critério de
 * `requireAdmin` (agente de IA nunca). Usado só para ESCONDER controles na
 * interface; a barreira real é o `requireAdmin` de cada rota. */
export function canManageActionStages(user: {
  role: string;
  kind?: string | null;
}): boolean {
  return user.role === "ADMIN" && user.kind !== "AI";
}

/** Comparação de nomes: sem acento, sem caixa, espaços colapsados. */
export function normalizeStageName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function stageKeyFromName(name: string): string {
  const key = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return key.length >= 2 ? key : "ETAPA";
}

export function toStageDTO(
  stage: LegalActionStage,
  actionCount?: number,
): LegalActionStageDTO {
  return {
    id: stage.id,
    key: stage.key,
    name: stage.name,
    color: stage.color,
    sortOrder: stage.sortOrder,
    active: stage.active,
    pipelineId: stage.pipelineId,
    isClosing: stage.isClosing,
    protected: isProtectedStageKey(stage.key),
    ...(actionCount === undefined ? {} : { actionCount }),
  };
}

const ACTIVE_ORDER = [
  { sortOrder: "asc" as const },
  { id: "asc" as const },
] satisfies Prisma.LegalActionStageOrderByWithRelationInput[];

export async function listLegalActionStages(
  options: { withCounts?: boolean; pipelineId?: number } = {},
): Promise<LegalActionStageDTO[]> {
  const where = options.pipelineId ? { pipelineId: options.pipelineId } : {};
  if (!options.withCounts) {
    return (
      await prisma.legalActionStage.findMany({ where, orderBy: ACTIVE_ORDER })
    ).map((stage) => toStageDTO(stage));
  }
  const stages = await prisma.legalActionStage.findMany({
    where,
    orderBy: ACTIVE_ORDER,
    include: { _count: { select: { actions: true } } },
  });
  return stages.map(({ _count, ...stage }) =>
    toStageDTO(stage, _count.actions),
  );
}

async function assertUniqueName(
  db: Prisma.TransactionClient,
  pipelineId: number,
  name: string,
  exceptId?: number,
) {
  const wanted = normalizeStageName(name);
  const active = await db.legalActionStage.findMany({
    where: {
      pipelineId,
      active: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { name: true },
  });
  if (active.some((stage) => normalizeStageName(stage.name) === wanted)) {
    throw new ActionStageError(`Já existe uma etapa chamada "${name}".`, 409);
  }
}

async function uniqueKey(
  db: Prisma.TransactionClient,
  pipelineId: number,
  base: string,
): Promise<string> {
  const taken = new Set(
    (
      await db.legalActionStage.findMany({
        where: { pipelineId, key: { startsWith: base } },
        select: { key: true },
      })
    ).map((stage) => stage.key),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}_${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Grava `sortOrder` = 10, 20, 30… na ordem dada. */
async function renumber(db: Prisma.TransactionClient, orderedIds: number[]) {
  for (const [index, id] of orderedIds.entries()) {
    await db.legalActionStage.update({
      where: { id },
      data: { sortOrder: (index + 1) * SORT_STEP },
    });
  }
}

export async function createLegalActionStage(
  input: LegalActionStageCreateInput,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionStageDTO> {
  return runInTransaction(db, async (tx) => {
    const pipelineId = input.pipelineId ?? (await getGeneralPipelineId(tx));
    const pipeline = await tx.legalActionPipeline.findUnique({
      where: { id: pipelineId },
      select: { active: true },
    });
    if (!pipeline?.active) {
      throw new ActionStageError("Pipeline não encontrado ou arquivado", 404);
    }
    await assertUniqueName(tx, pipelineId, input.name);
    const key = await uniqueKey(
      tx,
      pipelineId,
      input.key ?? stageKeyFromName(input.name),
    );
    const active = await tx.legalActionStage.findMany({
      where: { pipelineId, active: true },
      orderBy: ACTIVE_ORDER,
      select: { id: true, sortOrder: true },
    });

    let sortOrder = input.sortOrder;
    if (input.position === undefined && sortOrder === undefined) {
      sortOrder = (active.at(-1)?.sortOrder ?? 0) + SORT_STEP;
    }
    const stage = await tx.legalActionStage.create({
      data: {
        name: input.name,
        key,
        color: input.color,
        sortOrder: sortOrder ?? 0,
        pipelineId,
        isClosing: input.isClosing ?? false,
      },
    });
    if (input.position !== undefined) {
      const ids = active.map((item) => item.id);
      ids.splice(Math.min(input.position, ids.length), 0, stage.id);
      await renumber(tx, ids);
    }
    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "LegalActionStage",
        entityId: stage.id,
        changes: { name: input.name, key, color: input.color, pipelineId },
      },
      tx,
    );
    const created = await tx.legalActionStage.findUniqueOrThrow({
      where: { id: stage.id },
    });
    return toStageDTO(created);
  });
}

export async function updateLegalActionStage(
  id: number,
  input: LegalActionStageUpdateInput,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionStageDTO> {
  return runInTransaction(db, async (tx) => {
    const existing = await tx.legalActionStage.findUnique({ where: { id } });
    if (!existing) throw new ActionStageError("Etapa não encontrada", 404);
    if (input.name !== undefined) {
      await assertUniqueName(tx, existing.pipelineId, input.name, id);
    }
    if (input.active === false && existing.active) {
      // Desativar = tirar do quadro. Mesmas travas da exclusão — sem isso a
      // tela de Configurações escondia as ações da etapa em silêncio.
      if (isProtectedStageKey(existing.key)) {
        throw new ActionStageError(
          "Esta etapa é usada pelas regras do sistema e não pode ser desativada.",
          409,
        );
      }
      const count = await tx.legalAction.count({ where: { stageId: id } });
      if (count > 0) {
        throw new ActionStageError(
          `A etapa tem ${count} ${count === 1 ? "ação" : "ações"}. Exclua pelo Kanban para transferi-las antes.`,
          409,
          { actionCount: count },
        );
      }
    }
    if (input.active === true && !existing.active && input.name === undefined) {
      await assertUniqueName(tx, existing.pipelineId, existing.name, id);
    }
    const stage = await tx.legalActionStage.update({
      where: { id },
      data: input,
    });
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "LegalActionStage",
        entityId: id,
        changes: input,
      },
      tx,
    );
    return toStageDTO(stage);
  });
}

/**
 * Nova ordem das colunas. Exige a lista COMPLETA das etapas ativas: se
 * alguém criou/excluiu uma etapa enquanto o quadro estava aberto, a ordem
 * enviada é de um quadro velho — 409 em vez de embaralhar o que o outro fez.
 */
export async function reorderLegalActionStages(
  stageIds: number[],
  actorId: number,
  db: DbClient = prisma,
  pipelineIdInput?: number,
): Promise<LegalActionStageDTO[]> {
  return runInTransaction(db, async (tx) => {
    const pipelineId =
      pipelineIdInput ??
      (
        await tx.legalActionStage.findUnique({
          where: { id: stageIds[0] },
          select: { pipelineId: true },
        })
      )?.pipelineId;
    if (!pipelineId) throw new ActionStageError("Etapa não encontrada", 404);
    const active = await tx.legalActionStage.findMany({
      where: { pipelineId, active: true },
      select: { id: true },
    });
    const current = new Set(active.map((stage) => stage.id));
    if (
      current.size !== stageIds.length ||
      stageIds.some((id) => !current.has(id))
    ) {
      throw new ActionStageError(
        "As etapas mudaram enquanto você reorganizava. Recarregue o quadro e tente de novo.",
        409,
      );
    }
    await renumber(tx, stageIds);
    await recordAudit(
      {
        actorId,
        action: "REORDER",
        entityType: "LegalActionStage",
        entityId: "ordem",
        changes: { stageIds, pipelineId },
      },
      tx,
    );
    return (
      await tx.legalActionStage.findMany({
        where: { pipelineId, active: true },
        orderBy: ACTIVE_ORDER,
      })
    ).map((stage) => toStageDTO(stage));
  });
}

/**
 * "Exclui" a etapa (desativa). Se houver ações, `transferToStageId` é
 * obrigatório: elas vão para lá, cada uma com sua linha de histórico. Nenhuma
 * ação é apagada. Destino terminal (Concluída/Cancelada) é recusado — fechar
 * ações em lote não é efeito colateral de reorganizar o quadro, e tarefa do
 * workflow só fecha pelo caso.
 */
export async function deleteLegalActionStage(
  id: number,
  transferToStageId: number | undefined,
  actorId: number,
  db: DbClient = prisma,
): Promise<{ transferred: number }> {
  return runInTransaction(db, async (tx) => {
    const stage = await tx.legalActionStage.findUnique({ where: { id } });
    if (!stage || !stage.active) {
      throw new ActionStageError("Etapa não encontrada", 404);
    }
    if (isProtectedStageKey(stage.key)) {
      throw new ActionStageError(
        "Esta etapa é usada pelas regras do sistema e não pode ser excluída.",
        409,
      );
    }
    const actions = await tx.legalAction.findMany({
      where: { stageId: id },
      select: { id: true },
    });
    const actionIds = actions.map((action) => action.id);

    if (actionIds.length > 0) {
      if (!transferToStageId) {
        throw new ActionStageError(
          `A etapa tem ${actionIds.length} ${actionIds.length === 1 ? "ação" : "ações"}. Escolha para qual etapa transferi-las.`,
          409,
          { actionCount: actionIds.length },
        );
      }
      if (transferToStageId === id) {
        throw new ActionStageError(
          "Escolha uma etapa diferente da que será excluída.",
        );
      }
      const target = await tx.legalActionStage.findFirst({
        where: { id: transferToStageId, active: true },
      });
      if (!target) throw new ActionStageError("Etapa de destino inválida");
      if (target.pipelineId !== stage.pipelineId) {
        throw new ActionStageError(
          "Transfira as ações para uma etapa do mesmo pipeline.",
        );
      }
      if (TERMINAL_KEYS.includes(target.key)) {
        throw new ActionStageError(
          "Não é possível transferir para uma etapa de encerramento. Escolha uma etapa em andamento.",
        );
      }
      const moved = await tx.legalAction.updateMany({
        where: { id: { in: actionIds }, stageId: id },
        data: { stageId: target.id },
      });
      // Alguém moveu uma dessas ações entre a leitura e aqui: o histórico
      // abaixo registraria uma transferência que não aconteceu. Aborta.
      if (moved.count !== actionIds.length) {
        throw new ActionStageError(
          "Ações desta etapa foram movidas durante a exclusão. Tente de novo.",
          409,
        );
      }
      await tx.legalActionStageHistory.createMany({
        data: actionIds.map((actionId) => ({
          actionId,
          fromStageId: id,
          toStageId: target.id,
          changedById: actorId,
        })),
      });
    }

    // Uma ação criada nesta etapa entre a leitura e a transferência ficaria
    // invisível no quadro: aborta a transação inteira em vez de escondê-la.
    const left = await tx.legalAction.count({ where: { stageId: id } });
    if (left > 0) {
      throw new ActionStageError(
        "Novas ações entraram nesta etapa durante a exclusão. Tente de novo.",
        409,
      );
    }

    await tx.legalActionStage.update({
      where: { id },
      data: { active: false },
    });
    await recordAudit(
      {
        actorId,
        action: "DELETE",
        entityType: "LegalActionStage",
        entityId: id,
        changes: {
          name: stage.name,
          transferToStageId: transferToStageId ?? null,
          actionIds,
        },
      },
      tx,
    );
    return { transferred: actionIds.length };
  });
}
