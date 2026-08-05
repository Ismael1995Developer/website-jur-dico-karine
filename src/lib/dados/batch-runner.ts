/**
 * Orquestra um DataImportBatch: validação (dry-run, popula DataImportRow) e
 * execução (grava de verdade). Sem framework aqui de propósito — quem decide
 * síncrono vs. segundo plano (`after()`) é a rota de API; isso mantém este
 * módulo testável com adapters falsos, sem contexto de request do Next.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAdapter } from "./adapters";
import { PROGRESS_CHUNK_SIZE } from "./limits";
import { processRow } from "./row-processor";
import { readImportFile } from "./storage";
import type {
  EmptyCellPolicy,
  EntityKind,
  ImportMode,
  MappedRow,
  RowStatus,
} from "./types";
import {
  autoMapHeaders,
  findSheet,
  loadWorkbookFromBuffer,
  mapParsedRow,
  parseSheet,
} from "./workbook";

interface PreviewCounts {
  total: number;
  valid: number;
  error: number;
  warning: number;
}

interface ExecutionCounts {
  created: number;
  updated: number;
  skipped: number;
  error: number;
}

function tallyPreview(counts: PreviewCounts, status: RowStatus): void {
  counts.total += 1;
  if (status === "VALID") counts.valid += 1;
  else if (status === "ERROR") counts.error += 1;
  else if (status === "WARNING") counts.warning += 1;
  // SKIPPED_* também contam em "total" mas não em nenhum outro balde aqui —
  // o total de linhas sem alteração é `total - valid - error - warning`.
}

function tallyExecution(counts: ExecutionCounts, status: RowStatus): void {
  if (status === "CREATED") counts.created += 1;
  else if (status === "UPDATED") counts.updated += 1;
  else if (status === "SKIPPED_NO_CHANGE" || status === "SKIPPED_EXISTING")
    counts.skipped += 1;
  else if (status === "ERROR") counts.error += 1;
}

/** Etapa 3-5 do assistente: lê o arquivo, aplica o mapeamento e roda cada linha em dry-run. */
export async function runValidation(
  batchId: number,
  pendingIdentities?: Set<string>,
): Promise<void> {
  await prisma.dataImportBatch.update({
    where: { id: batchId },
    data: {
      status: "VALIDATING",
      startedAt: new Date(),
      finishedAt: null,
      errorMessage: null,
    },
  });

  const batch = await prisma.dataImportBatch.findUniqueOrThrow({
    where: { id: batchId },
  });
  try {
    const entityType = batch.entityType as EntityKind;
    const adapter = getAdapter(entityType);
    const mapping =
      (batch.columnMapping as Record<string, string | null> | null) ?? {};

    const buffer = await readImportFile(batch.storagePath!);
    const workbook = await loadWorkbookFromBuffer(buffer);
    const sheet =
      findSheet(workbook, adapter.sheetName) ?? workbook.worksheets[0];
    if (!sheet)
      throw new Error(
        `Planilha "${adapter.sheetName}" não encontrada no arquivo.`,
      );
    const parsed = parseSheet(sheet);

    await prisma.dataImportRow.deleteMany({ where: { batchId } });

    const counts: PreviewCounts = { total: 0, valid: 0, error: 0, warning: 0 };
    const chunkSize = PROGRESS_CHUNK_SIZE[entityType];
    let buffer_: Prisma.DataImportRowCreateManyInput[] = [];

    for (const parsedRow of parsed.rows) {
      const mappedRow = mapParsedRow(parsedRow.cells, mapping);
      const result = await processRow({
        adapter,
        row: mappedRow,
        rowNumber: parsedRow.rowNumber,
        mode: batch.mode as ImportMode,
        emptyCellPolicy: batch.emptyCellPolicy as EmptyCellPolicy,
        actorId: batch.userId ?? 0,
        batchId,
        dryRun: true,
        pendingIdentities,
      });
      tallyPreview(counts, result.status);
      buffer_.push({
        batchId,
        rowNumber: result.rowNumber,
        status: result.status,
        entityId: result.entityId,
        matchedBy: result.matchedBy,
        errorMessage: result.errorMessage,
        fieldChanges: (result.fieldChanges ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
        rawData: result.rawData as Prisma.InputJsonValue,
      });

      if (buffer_.length >= chunkSize) {
        await prisma.dataImportRow.createMany({ data: buffer_ });
        buffer_ = [];
        await prisma.dataImportBatch.update({
          where: { id: batchId },
          data: {
            totalRows: counts.total,
            validRows: counts.valid,
            errorRows: counts.error,
            warningRows: counts.warning,
          },
        });
      }
    }
    if (buffer_.length > 0)
      await prisma.dataImportRow.createMany({ data: buffer_ });

    await prisma.dataImportBatch.update({
      where: { id: batchId },
      data: {
        status: "VALIDATED",
        totalRows: counts.total,
        validRows: counts.valid,
        errorRows: counts.error,
        warningRows: counts.warning,
        finishedAt: new Date(),
      },
    });
  } catch (error) {
    await prisma.dataImportBatch.update({
      where: { id: batchId },
      data: {
        status: "FAILED",
        errorMessage:
          error instanceof Error
            ? error.message
            : "Falha ao validar o arquivo.",
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}

async function isCanceled(batchId: number): Promise<boolean> {
  const current = await prisma.dataImportBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  return current?.status === "CANCELED";
}

/** Etapa 6-7 do assistente: reprocessa cada `DataImportRow` já validado, agora gravando de verdade. */
export async function runExecution(
  batchId: number,
  actorId: number,
): Promise<void> {
  const batch = await prisma.dataImportBatch.findUniqueOrThrow({
    where: { id: batchId },
  });
  const entityType = batch.entityType as EntityKind;
  const adapter = getAdapter(entityType);

  await prisma.dataImportBatch.update({
    where: { id: batchId },
    data: { status: "PROCESSING", startedAt: new Date(), finishedAt: null },
  });

  const rows = await prisma.dataImportRow.findMany({
    where: { batchId },
    orderBy: { rowNumber: "asc" },
  });
  const counts: ExecutionCounts = {
    created: 0,
    updated: 0,
    skipped: 0,
    error: 0,
  };
  const chunkSize = PROGRESS_CHUNK_SIZE[entityType];
  let sinceFlush = 0;

  for (const row of rows) {
    if (sinceFlush >= chunkSize) {
      sinceFlush = 0;
      if (await isCanceled(batchId)) {
        await prisma.dataImportBatch.update({
          where: { id: batchId },
          data: {
            createdRows: counts.created,
            updatedRows: counts.updated,
            skippedRows: counts.skipped,
            errorRows: counts.error,
            finishedAt: new Date(),
          },
        });
        return;
      }
      await prisma.dataImportBatch.update({
        where: { id: batchId },
        data: {
          createdRows: counts.created,
          updatedRows: counts.updated,
          skippedRows: counts.skipped,
          errorRows: counts.error,
        },
      });
    }

    if (row.status === "ERROR") {
      counts.error += 1;
      sinceFlush += 1;
      continue;
    }

    const result = await processRow({
      adapter,
      row: row.rawData as MappedRow,
      rowNumber: row.rowNumber,
      mode: batch.mode as ImportMode,
      emptyCellPolicy: batch.emptyCellPolicy as EmptyCellPolicy,
      actorId,
      batchId,
      dryRun: false,
    });
    tallyExecution(counts, result.status);
    sinceFlush += 1;

    await prisma.dataImportRow.update({
      where: { id: row.id },
      data: {
        status: result.status,
        entityId: result.entityId,
        matchedBy: result.matchedBy,
        errorMessage: result.errorMessage,
        fieldChanges: (result.fieldChanges ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      },
    });
  }

  const finalStatus = counts.error > 0 ? "COMPLETED_WITH_ERRORS" : "COMPLETED";
  await prisma.dataImportBatch.update({
    where: { id: batchId },
    data: {
      status: finalStatus,
      createdRows: counts.created,
      updatedRows: counts.updated,
      skippedRows: counts.skipped,
      errorRows: counts.error,
      finishedAt: new Date(),
    },
  });
}

/** Cria o mapeamento automático a partir do modelo oficial (cabeçalhos exatamente iguais). */
export async function suggestColumnMapping(
  storagePath: string,
  sheetName: string,
  columns: Parameters<typeof autoMapHeaders>[1],
): Promise<Record<string, string | null>> {
  const buffer = await readImportFile(storagePath);
  const workbook = await loadWorkbookFromBuffer(buffer);
  const sheet = findSheet(workbook, sheetName) ?? workbook.worksheets[0];
  if (!sheet) return {};
  const parsed = parseSheet(sheet);
  return autoMapHeaders(parsed.headers, columns);
}
