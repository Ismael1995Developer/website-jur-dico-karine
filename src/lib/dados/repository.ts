/**
 * CRUD de DataImportBatch/DataImportRow/DataExportBatch + histórico
 * unificado (Configurações — Importação e exportação de dados > Histórico).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteImportFile } from "./storage";
import type {
  BatchStatus,
  EmptyCellPolicy,
  EntityKind,
  ImportMode,
  RowStatus,
} from "./types";

const HISTORY_PAGE_SIZE = 20;

export interface CreateBatchInput {
  entityType: EntityKind;
  mode: ImportMode;
  emptyCellPolicy: EmptyCellPolicy;
  fileName: string;
  fileHash: string;
  storagePath: string;
  userId: number;
  groupId?: string;
}

export async function createImportBatch(input: CreateBatchInput) {
  return prisma.dataImportBatch.create({
    data: {
      entityType: input.entityType,
      mode: input.mode,
      emptyCellPolicy: input.emptyCellPolicy,
      fileName: input.fileName,
      fileHash: input.fileHash,
      storagePath: input.storagePath,
      userId: input.userId,
      groupId: input.groupId ?? null,
      status: "PENDING",
    },
  });
}

export async function saveColumnMapping(
  batchId: number,
  mapping: Record<string, string | null>,
) {
  return prisma.dataImportBatch.update({
    where: { id: batchId },
    data: { columnMapping: mapping as Prisma.InputJsonValue },
  });
}

export async function getImportBatch(batchId: number) {
  return prisma.dataImportBatch.findUnique({
    where: { id: batchId },
    include: { user: { select: { name: true } } },
  });
}

export async function findRecentImportByHash(
  entityType: EntityKind,
  fileHash: string,
) {
  return prisma.dataImportBatch.findFirst({
    where: {
      entityType,
      fileHash,
      status: { in: ["COMPLETED", "COMPLETED_WITH_ERRORS"] },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, createdRows: true, updatedRows: true },
  });
}

export async function listImportRows(
  batchId: number,
  opts: { page?: number; pageSize?: number; status?: RowStatus } = {},
) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = opts.pageSize ?? 50;
  const where: Prisma.DataImportRowWhereInput = { batchId };
  if (opts.status) where.status = opts.status;

  const [total, rows] = await Promise.all([
    prisma.dataImportRow.count({ where }),
    prisma.dataImportRow.findMany({
      where,
      orderBy: { rowNumber: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { total, page, pageSize, rows };
}

export async function setBatchStatus(
  batchId: number,
  status: BatchStatus,
  extra: Prisma.DataImportBatchUpdateInput = {},
) {
  return prisma.dataImportBatch.update({
    where: { id: batchId },
    data: { status, ...extra },
  });
}

export async function recordExportBatch(input: {
  entityType: string;
  fileName: string;
  filters: unknown;
  rowCount: number;
  userId: number;
}) {
  return prisma.dataExportBatch.create({
    data: {
      entityType: input.entityType,
      fileName: input.fileName,
      filters: (input.filters ?? {}) as Prisma.InputJsonValue,
      rowCount: input.rowCount,
      userId: input.userId,
    },
  });
}

export interface HistoryEntry {
  id: number;
  kind: "import" | "export";
  entityType: string;
  fileName: string;
  status: string | null;
  rowCount: number;
  userName: string | null;
  createdAt: string;
}

/**
 * Histórico combinado (import + export), ordenado por data. Simples
 * merge-then-slice — volume esperado é baixo (escritório único), não
 * justifica um cursor composto entre as duas tabelas.
 */
export async function listHistory(
  opts: { page?: number; pageSize?: number } = {},
): Promise<{
  items: HistoryEntry[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = opts.pageSize ?? HISTORY_PAGE_SIZE;
  const take = page * pageSize;

  const [imports, exportsRows, importTotal, exportTotal] = await Promise.all([
    prisma.dataImportBatch.findMany({
      orderBy: { createdAt: "desc" },
      take,
      include: { user: { select: { name: true } } },
    }),
    prisma.dataExportBatch.findMany({
      orderBy: { createdAt: "desc" },
      take,
      include: { user: { select: { name: true } } },
    }),
    prisma.dataImportBatch.count(),
    prisma.dataExportBatch.count(),
  ]);

  const merged: HistoryEntry[] = [
    ...imports.map((b) => ({
      id: b.id,
      kind: "import" as const,
      entityType: b.entityType,
      fileName: b.fileName,
      status: b.status,
      rowCount: b.totalRows,
      userName: b.user?.name ?? null,
      createdAt: b.createdAt.toISOString(),
    })),
    ...exportsRows.map((e) => ({
      id: e.id,
      kind: "export" as const,
      entityType: e.entityType,
      fileName: e.fileName,
      status: null,
      rowCount: e.rowCount,
      userName: e.user?.name ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice((page - 1) * pageSize, page * pageSize);

  return { items: merged, total: importTotal + exportTotal, page, pageSize };
}

/**
 * Roda no boot do servidor (`instrumentation.ts`): um lote preso em
 * PROCESSING/VALIDATING sem progresso recente sobreviveu a uma queda do
 * processo (deploy do Watchtower, OOM) — marca como FAILED em vez de deixar
 * "processando" para sempre sem ninguém retomando o trabalho.
 */
export async function reconcileStuckBatches(
  staleMinutes: number,
): Promise<number> {
  const staleBefore = new Date(Date.now() - staleMinutes * 60_000);
  const result = await prisma.dataImportBatch.updateMany({
    where: {
      status: { in: ["PROCESSING", "VALIDATING"] },
      updatedAt: { lt: staleBefore },
    },
    data: {
      status: "FAILED",
      errorMessage: "Interrompido por reinício do servidor.",
      finishedAt: new Date(),
    },
  });
  return result.count;
}

/** Apaga do disco os arquivos originais de lotes já terminais há mais de `retentionHours` — os metadados continuam no histórico. */
export async function cleanupOldImportFiles(
  retentionHours: number,
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionHours * 60 * 60_000);
  const batches = await prisma.dataImportBatch.findMany({
    where: {
      storagePath: { not: null },
      status: {
        in: [
          "COMPLETED",
          "COMPLETED_WITH_ERRORS",
          "CANCELED",
          "FAILED",
          "ROLLED_BACK",
          "VALIDATED",
        ],
      },
      OR: [
        { finishedAt: { lt: cutoff } },
        { finishedAt: null, updatedAt: { lt: cutoff } },
      ],
    },
    select: { id: true, storagePath: true },
  });
  for (const batch of batches) {
    await deleteImportFile(batch.storagePath);
    await prisma.dataImportBatch.update({
      where: { id: batch.id },
      data: { storagePath: null },
    });
  }
  return batches.length;
}
