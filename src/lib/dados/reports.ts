/**
 * Relatório de resultado e planilha de erros (downloads da Etapa 7 do
 * assistente). A planilha de erros reaproveita as MESMAS colunas do modelo
 * de importação — dá para corrigir direto nela e reimportar.
 */
import ExcelJS from "exceljs";
import type { DataImportRow } from "@prisma/client";
import type { EntityAdapter } from "./types";
import { formatDateTimeBR } from "@/lib/datas";
import { workbookToBuffer } from "./workbook";

export async function buildErrorReportWorkbook(
  adapter: Pick<EntityAdapter, "columns" | "sheetName">,
  rows: DataImportRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(
    `${adapter.sheetName} — Erros`.slice(0, 31),
  );

  sheet.columns = [
    { header: "Linha na planilha original", key: "_rowNumber", width: 14 },
    ...adapter.columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width ?? 20,
    })),
    { header: "Erro / revisar", key: "_error", width: 70 },
  ];
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFB91C1C" },
  };
  headerRow.alignment = { vertical: "middle" };

  for (const row of rows) {
    const raw = (row.rawData ?? {}) as Record<string, unknown>;
    const added = sheet.addRow({
      _rowNumber: row.rowNumber,
      ...raw,
      _error: row.errorMessage ?? "",
    });
    added.getCell("_error").alignment = { wrapText: true };
  }

  return workbookToBuffer(workbook);
}

export interface SummaryBatchInfo {
  fileName: string;
  status: string;
  totalRows: number;
  validRows: number;
  createdRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  /** Criadas com aviso, marcadas "revisar" (já contadas em createdRows). */
  reviewRows?: number;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export async function buildSummaryReportWorkbook(
  batch: SummaryBatchInfo,
  entityLabel: string,
  userName: string | null,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Resumo");
  sheet.columns = [
    { header: "Item", key: "item", width: 32 },
    { header: "Valor", key: "value", width: 46 },
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A5F" },
  };

  const durationMs =
    batch.startedAt && batch.finishedAt
      ? batch.finishedAt.getTime() - batch.startedAt.getTime()
      : null;

  const entries: [string, string | number][] = [
    ["Entidade", entityLabel],
    ["Arquivo", batch.fileName],
    ["Situação", batch.status],
    ["Total de linhas processadas", batch.totalRows],
    ["Válidas", batch.validRows],
    ["Registros criados", batch.createdRows],
    ["Criados com aviso (revisar)", batch.reviewRows ?? 0],
    ["Registros atualizados", batch.updatedRows],
    ["Sem alteração / ignorados", batch.skippedRows],
    ["Linhas com erro", batch.errorRows],
    ["Responsável pela importação", userName ?? "—"],
    // Hora de São Paulo (planilha montada no servidor, que roda em UTC).
    ["Início", formatDateTimeBR(batch.startedAt)],
    ["Fim", formatDateTimeBR(batch.finishedAt)],
    [
      "Duração",
      durationMs != null ? `${(durationMs / 1000).toFixed(1)} s` : "—",
    ],
  ];
  for (const [item, value] of entries) sheet.addRow({ item, value });

  return workbookToBuffer(workbook);
}
