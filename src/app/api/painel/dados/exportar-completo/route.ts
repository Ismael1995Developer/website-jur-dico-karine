import { NextRequest } from "next/server";
import { requireExportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  agreementAdapter,
  clientAdapter,
  processAdapter,
} from "@/lib/dados/adapters";
import {
  buildFullExportWorkbook,
  workbookToBuffer,
} from "@/lib/dados/workbook";
import {
  findAgreementIdsForExport,
  findClientIdsForExport,
  findProcessIdsForExport,
} from "@/lib/dados/export-queries";
import { recordExportBatch } from "@/lib/dados/repository";
import { xlsxResponse } from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/painel/dados/exportar-completo — Clientes + Processos + Acordos num único workbook. */
export async function POST(_req: NextRequest) {
  try {
    const user = await requireExportAccess();

    const [clientIds, processIds, agreementIds] = await Promise.all([
      findClientIdsForExport({}),
      findProcessIdsForExport({}),
      findAgreementIdsForExport({}),
    ]);

    const [clientRecords, processRecords, agreementRecords] = await Promise.all(
      [
        Promise.all(clientIds.map((id) => clientAdapter.getById(id))),
        Promise.all(processIds.map((id) => processAdapter.getById(id))),
        Promise.all(agreementIds.map((id) => agreementAdapter.getById(id))),
      ],
    );

    function notNull<T>(value: T | null): value is T {
      return value != null;
    }

    const entries = [
      {
        adapter: clientAdapter,
        rows: clientRecords
          .filter(notNull)
          .map((r) => clientAdapter.toExportRow(r)),
      },
      {
        adapter: processAdapter,
        rows: processRecords
          .filter(notNull)
          .map((r) => processAdapter.toExportRow(r)),
      },
      {
        adapter: agreementAdapter,
        rows: agreementRecords
          .filter(notNull)
          .map((r) => agreementAdapter.toExportRow(r)),
      },
    ];

    const workbook = await buildFullExportWorkbook(entries);
    const buffer = await workbookToBuffer(workbook);
    const fileName = "base-completa-exportada.xlsx";
    const totalRows = entries.reduce((sum, e) => sum + e.rows.length, 0);

    await recordExportBatch({
      entityType: "Full",
      fileName,
      filters: {},
      rowCount: totalRows,
      userId: user.id,
    });

    return xlsxResponse(buffer, fileName);
  } catch (error) {
    return handleApiError(error);
  }
}
