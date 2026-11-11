/**
 * Caixa de publicações — leitura e triagem humana das `CourtPublication` e
 * decisão das `PublicationSuggestion`. Toda mudança grava AuditLog.
 *
 * Status da publicação:
 *   NOVA (sem processo) ⇄ VINCULADA (com processo) → TRATADA | DESCARTADA,
 *   e "reabrir" volta para NOVA/VINCULADA conforme houver processo.
 * Desvincular, tratar e descartar tornam OBSOLETAS as sugestões pendentes.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { formatCnj } from "@/lib/processos/cnj";
import { moveLegalAction, LegalActionError } from "@/lib/acoes/repository";
import { PUBLICATION_CATEGORY_LABELS, isPublicationCategory } from "./classify";
import { applyRulesForPublication } from "./rules";
import { extractValuesForPublication } from "@/lib/processos/value-repository";
import { buildProcessPrefill, type ProcessPrefill } from "./prefill";
import { extractHearingHint, type HearingHint } from "./hearing-hint";

export class PublicationError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "PublicationError";
  }
}

export const PUBLICATION_STATUSES = [
  "NOVA",
  "VINCULADA",
  "TRATADA",
  "DESCARTADA",
] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/* --------------------------------- leitura -------------------------------- */

const publicationInclude = {
  process: {
    select: {
      id: true,
      processNumber: true,
      client: { select: { id: true, name: true } },
    },
  },
  handledBy: { select: { id: true, name: true } },
  suggestions: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      status: true,
      ruleKey: true,
      mode: true,
      reason: true,
      decidedAt: true,
      appliedAt: true,
      revertedAt: true,
      action: {
        select: {
          id: true,
          title: true,
          stageId: true,
          responsibleId: true,
        },
      },
      fromStage: { select: { id: true, key: true, name: true } },
      toStage: { select: { id: true, key: true, name: true } },
    },
  },
} satisfies Prisma.CourtPublicationInclude;

type PublicationRow = Prisma.CourtPublicationGetPayload<{
  include: typeof publicationInclude;
}>;

export interface PublicationDTO {
  id: number;
  provider: string;
  processNumber: string | null;
  processNumberMasked: string | null;
  availableAt: string; // YYYY-MM-DD
  tribunal: string | null;
  orgao: string | null;
  classe: string | null;
  tipoComunicacao: string | null;
  tipoDocumento: string | null;
  link: string | null;
  text: string;
  category: string;
  categoryLabel: string;
  status: string;
  handleNote: string | null;
  handledAt: string | null;
  handledBy: { id: number; name: string } | null;
  process: {
    id: number;
    processNumber: string | null;
    client: { id: number; name: string };
  } | null;
  prefill: ProcessPrefill | null;
  /** Audiência: data/hora sugeridas pelo texto (só pré-preenche). */
  hearingHint: HearingHint | null;
  suggestions: Array<{
    id: number;
    status: string;
    ruleKey: string;
    /** OBSERVAR | SUGERIR | AUTOMATICO. */
    mode: string;
    /** Regra automática que caiu em sugestão: por quê. */
    reason: string | null;
    decidedAt: string | null;
    appliedAt: string | null;
    revertedAt: string | null;
    action: {
      id: number;
      title: string;
      stageId: number;
      responsibleId: number | null;
    };
    fromStage: { id: number; key: string; name: string };
    toStage: { id: number; key: string; name: string };
  }>;
}

function toDTO(row: PublicationRow): PublicationDTO {
  return {
    id: row.id,
    provider: row.provider,
    processNumber: row.processNumber,
    processNumberMasked: row.processNumber
      ? formatCnj(row.processNumber)
      : null,
    availableAt: row.availableAt.toISOString().slice(0, 10),
    tribunal: row.tribunal,
    orgao: row.orgao,
    classe: row.classe,
    tipoComunicacao: row.tipoComunicacao,
    tipoDocumento: row.tipoDocumento,
    link: row.link,
    text: row.text,
    category: row.category,
    categoryLabel: isPublicationCategory(row.category)
      ? PUBLICATION_CATEGORY_LABELS[row.category]
      : row.category,
    status: row.status,
    handleNote: row.handleNote,
    handledAt: row.handledAt?.toISOString() ?? null,
    handledBy: row.handledBy,
    process: row.process,
    prefill: row.processId ? null : buildProcessPrefill(row),
    hearingHint:
      row.category === "AUDIENCIA" ? extractHearingHint(row.text) : null,
    suggestions: row.suggestions.map((s) => ({
      ...s,
      decidedAt: s.decidedAt?.toISOString() ?? null,
      appliedAt: s.appliedAt?.toISOString() ?? null,
      revertedAt: s.revertedAt?.toISOString() ?? null,
    })),
  };
}

export interface ListPublicationsInput {
  status?: PublicationStatus | "ABERTAS";
  processId?: number;
  category?: string;
  /** Só publicações que moveram alguma ação sozinhas (regra AUTOMATICO). */
  automatic?: boolean;
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function listPublications(
  input: ListPublicationsInput = {},
  db: DbClient = prisma,
): Promise<{
  items: PublicationDTO[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 30));
  const where: Prisma.CourtPublicationWhereInput = {};
  if (input.status === "ABERTAS") where.status = { in: ["NOVA", "VINCULADA"] };
  else if (input.status) where.status = input.status;
  if (input.processId) where.processId = input.processId;
  if (input.category) where.category = input.category;
  if (input.automatic) where.suggestions = { some: { status: "APLICADA" } };
  const q = input.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { text: { contains: q, mode: "insensitive" } },
      { orgao: { contains: q, mode: "insensitive" } },
      ...(digits.length >= 7 ? [{ processNumber: { contains: digits } }] : []),
    ];
  }
  const [rows, total] = await Promise.all([
    db.courtPublication.findMany({
      where,
      include: publicationInclude,
      orderBy: [{ availableAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.courtPublication.count({ where }),
  ]);
  return { items: rows.map(toDTO), total, page, pageSize };
}

export async function getPublication(
  id: number,
  db: DbClient = prisma,
): Promise<PublicationDTO | null> {
  const row = await db.courtPublication.findUnique({
    where: { id },
    include: publicationInclude,
  });
  return row ? toDTO(row) : null;
}

/** Contagem por status (abas da caixa). */
export async function countPublicationsByStatus(
  db: DbClient = prisma,
): Promise<Record<PublicationStatus, number>> {
  const rows = await db.courtPublication.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts = { NOVA: 0, VINCULADA: 0, TRATADA: 0, DESCARTADA: 0 };
  for (const row of rows) {
    if (row.status in counts) {
      counts[row.status as PublicationStatus] = row._count._all;
    }
  }
  return counts;
}

/** Sugestões PENDENTES por ação — badge do card no Kanban. */
export async function countPendingSuggestionsByAction(
  actionIds: number[],
  db: DbClient = prisma,
): Promise<Map<number, number>> {
  if (!actionIds.length) return new Map();
  const rows = await db.publicationSuggestion.groupBy({
    by: ["actionId"],
    where: { actionId: { in: actionIds }, status: "PENDENTE" },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.actionId, row._count._all]));
}

/* --------------------------------- triagem -------------------------------- */

async function loadForUpdate(id: number, db: DbClient) {
  const row = await db.courtPublication.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      processId: true,
      category: true,
      availableAt: true,
      text: true,
    },
  });
  if (!row) throw new PublicationError("Publicação não encontrada", 404);
  return row;
}

async function obsoletePending(publicationId: number, db: DbClient) {
  await db.publicationSuggestion.updateMany({
    where: { publicationId, status: "PENDENTE" },
    data: { status: "OBSOLETA" },
  });
}

export async function linkPublication(
  id: number,
  processId: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<PublicationDTO> {
  await runInTransaction(db, async (tx) => {
    const current = await loadForUpdate(id, tx);
    if (current.status === "TRATADA" || current.status === "DESCARTADA") {
      throw new PublicationError(
        "Reabra a publicação antes de mudar o vínculo.",
        409,
      );
    }
    const process = await tx.process.findUnique({
      where: { id: processId },
      select: { id: true },
    });
    if (!process) throw new PublicationError("Processo não encontrado", 404);
    if (current.processId !== processId) await obsoletePending(id, tx);
    await tx.courtPublication.update({
      where: { id },
      data: { processId, status: "VINCULADA" },
    });
    await applyRulesForPublication(
      {
        id,
        processId,
        category: current.category,
        availableAt: current.availableAt,
      },
      tx,
    );
    await extractValuesForPublication(
      { id, processId, text: current.text, availableAt: current.availableAt },
      tx,
    );
    await recordAudit(
      {
        actorId,
        action: "LINK_PUBLICATION",
        entityType: "CourtPublication",
        entityId: id,
        changes: { fromProcessId: current.processId, toProcessId: processId },
      },
      tx,
    );
  });
  return (await getPublication(id, db))!;
}

export async function unlinkPublication(
  id: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<PublicationDTO> {
  await runInTransaction(db, async (tx) => {
    const current = await loadForUpdate(id, tx);
    if (current.status !== "VINCULADA") {
      throw new PublicationError(
        "Só publicação vinculada pode ser desvinculada.",
        409,
      );
    }
    await obsoletePending(id, tx);
    await tx.courtPublication.update({
      where: { id },
      data: { processId: null, status: "NOVA" },
    });
    await recordAudit(
      {
        actorId,
        action: "UNLINK_PUBLICATION",
        entityType: "CourtPublication",
        entityId: id,
        changes: { fromProcessId: current.processId },
      },
      tx,
    );
  });
  return (await getPublication(id, db))!;
}

/** TRATADA (com nota opcional) ou DESCARTADA. */
export async function closePublication(
  id: number,
  outcome: "TRATADA" | "DESCARTADA",
  note: string | null,
  actorId: number,
  db: DbClient = prisma,
): Promise<PublicationDTO> {
  await runInTransaction(db, async (tx) => {
    const current = await loadForUpdate(id, tx);
    if (current.status === "TRATADA" || current.status === "DESCARTADA") {
      throw new PublicationError("Esta publicação já foi encerrada.", 409);
    }
    await obsoletePending(id, tx);
    await tx.courtPublication.update({
      where: { id },
      data: {
        status: outcome,
        handleNote: note?.trim() || null,
        handledById: actorId,
        handledAt: new Date(),
      },
    });
    await recordAudit(
      {
        actorId,
        action:
          outcome === "TRATADA" ? "HANDLE_PUBLICATION" : "DISMISS_PUBLICATION",
        entityType: "CourtPublication",
        entityId: id,
        changes: { fromStatus: current.status, note: note?.trim() || null },
      },
      tx,
    );
  });
  return (await getPublication(id, db))!;
}

export async function reopenPublication(
  id: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<PublicationDTO> {
  await runInTransaction(db, async (tx) => {
    const current = await loadForUpdate(id, tx);
    if (current.status !== "TRATADA" && current.status !== "DESCARTADA") {
      throw new PublicationError("A publicação já está aberta.", 409);
    }
    await tx.courtPublication.update({
      where: { id },
      data: {
        status: current.processId ? "VINCULADA" : "NOVA",
        handledById: null,
        handledAt: null,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "REOPEN_PUBLICATION",
        entityType: "CourtPublication",
        entityId: id,
        changes: { fromStatus: current.status },
      },
      tx,
    );
  });
  return (await getPublication(id, db))!;
}

/* -------------------------------- sugestões ------------------------------- */

export async function getSuggestionForDecision(
  id: number,
  db: DbClient = prisma,
) {
  const suggestion = await db.publicationSuggestion.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      publicationId: true,
      fromStageId: true,
      toStageId: true,
      action: { select: { id: true, responsibleId: true } },
    },
  });
  if (!suggestion) throw new PublicationError("Sugestão não encontrada", 404);
  return suggestion;
}

/**
 * Aceitar = mover a ação pela regra existente (moveLegalAction com
 * `fromStageId`). Se a ação já saiu da etapa de origem, a sugestão vira
 * OBSOLETA e a resposta é 409 — nada é sobrescrito.
 */
export async function acceptSuggestion(
  id: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<{ status: "ACEITA" }> {
  const suggestion = await getSuggestionForDecision(id, db);
  if (suggestion.status !== "PENDENTE") {
    throw new PublicationError("Esta sugestão já foi decidida.", 409);
  }
  try {
    await runInTransaction(db, async (tx) => {
      // Trava a sugestão: duas pessoas aceitando ao mesmo tempo → só uma passa.
      const claimed = await tx.publicationSuggestion.updateMany({
        where: { id, status: "PENDENTE" },
        data: { status: "ACEITA", decidedById: actorId, decidedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new PublicationError("Esta sugestão já foi decidida.", 409);
      }
      await moveLegalAction(
        suggestion.action.id,
        suggestion.toStageId,
        actorId,
        tx,
        suggestion.fromStageId,
      );
      await recordAudit(
        {
          actorId,
          action: "ACCEPT_PUBLICATION_SUGGESTION",
          entityType: "PublicationSuggestion",
          entityId: id,
          changes: {
            publicationId: suggestion.publicationId,
            actionId: suggestion.action.id,
            fromStageId: suggestion.fromStageId,
            toStageId: suggestion.toStageId,
          },
        },
        tx,
      );
    });
  } catch (error) {
    if (error instanceof LegalActionError && error.status === 409) {
      // Só chega aqui quem obteve a trava (claimed). Com o `prisma` padrão a
      // transação já desfez o ACEITA; numa transação do chamador
      // (runInTransaction reaproveita o tx) ele continua lá — cobre os dois.
      await db.publicationSuggestion.updateMany({
        where: { id, status: { in: ["PENDENTE", "ACEITA"] } },
        data: { status: "OBSOLETA", decidedById: null, decidedAt: null },
      });
      throw new PublicationError(
        "A ação já mudou de etapa desde que a sugestão foi feita. A sugestão foi marcada como obsoleta.",
        409,
      );
    }
    throw error;
  }
  return { status: "ACEITA" };
}

export async function rejectSuggestion(
  id: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<{ status: "RECUSADA" }> {
  await runInTransaction(db, async (tx) => {
    const claimed = await tx.publicationSuggestion.updateMany({
      where: { id, status: "PENDENTE" },
      data: { status: "RECUSADA", decidedById: actorId, decidedAt: new Date() },
    });
    if (claimed.count === 0) {
      const exists = await tx.publicationSuggestion.count({ where: { id } });
      throw new PublicationError(
        exists ? "Esta sugestão já foi decidida." : "Sugestão não encontrada",
        exists ? 409 : 404,
      );
    }
    await recordAudit(
      {
        actorId,
        action: "REJECT_PUBLICATION_SUGGESTION",
        entityType: "PublicationSuggestion",
        entityId: id,
      },
      tx,
    );
  });
  return { status: "RECUSADA" };
}

/**
 * "Desfazer" de um movimento AUTOMÁTICO: volta a ação à etapa de origem pelo
 * mesmo caminho do Kanban (`fromStageId` = destino). Se alguém já mexeu na
 * ação, 409 e nada muda.
 */
export async function revertSuggestion(
  id: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<{ status: "DESFEITA" }> {
  const suggestion = await getSuggestionForDecision(id, db);
  if (suggestion.status !== "APLICADA") {
    throw new PublicationError(
      "Só um movimento automático pode ser desfeito.",
      409,
    );
  }
  try {
    await runInTransaction(db, async (tx) => {
      const claimed = await tx.publicationSuggestion.updateMany({
        where: { id, status: "APLICADA" },
        data: {
          status: "DESFEITA",
          revertedAt: new Date(),
          revertedById: actorId,
        },
      });
      if (claimed.count === 0) {
        throw new PublicationError("Este movimento já foi desfeito.", 409);
      }
      await moveLegalAction(
        suggestion.action.id,
        suggestion.fromStageId,
        actorId,
        tx,
        suggestion.toStageId,
      );
      await recordAudit(
        {
          actorId,
          action: "UNDO_AUTO_MOVE_STAGE",
          entityType: "PublicationSuggestion",
          entityId: id,
          changes: {
            actionId: suggestion.action.id,
            backToStageId: suggestion.fromStageId,
          },
        },
        tx,
      );
    });
  } catch (error) {
    if (error instanceof LegalActionError && error.status === 409) {
      // Numa transação do chamador o DESFEITA ficou: devolve a APLICADA.
      await db.publicationSuggestion.updateMany({
        where: { id, status: "DESFEITA", revertedById: actorId },
        data: { status: "APLICADA", revertedAt: null, revertedById: null },
      });
      throw new PublicationError(
        "A ação já mudou de etapa depois do movimento automático — nada foi desfeito.",
        409,
      );
    }
    throw error;
  }
  return { status: "DESFEITA" };
}
