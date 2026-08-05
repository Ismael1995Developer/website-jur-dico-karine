import { NextRequest, NextResponse } from "next/server";
import { requireExportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { buildExportWorkbook, workbookToBuffer } from "@/lib/dados/workbook";
import {
  findAgreementIdsForExport,
  findClientIdsForExport,
  findProcessIdsForExport,
} from "@/lib/dados/export-queries";
import { recordExportBatch } from "@/lib/dados/repository";
import { resolveEntityFromSlug, xlsxResponse } from "@/lib/dados/route-helpers";
import { exportarBodySchema } from "@/lib/dados/validation";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string }> };

const FINDERS: Record<EntityKind, typeof findClientIdsForExport> = {
  Client: findClientIdsForExport,
  Process: findProcessIdsForExport,
  Agreement: findAgreementIdsForExport,
};

/** POST /api/painel/dados/[entidade]/exportar — filtros (reaproveitando o vocabulário das listagens) + escopo + colunas -> .xlsx. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await requireExportAccess();
    const entityType = resolveEntityFromSlug(
      (await params).entidade,
    ) as EntityKind;
    const adapter = getAdapter(entityType);

    const raw = await req.json().catch(() => ({}));
    const filters = exportarBodySchema.parse(raw);

    const ids = await FINDERS[entityType](filters);
    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Nenhum registro encontrado com esses filtros." },
        { status: 404 },
      );
    }

    const records = (
      await Promise.all(ids.map((id) => adapter.getById(id)))
    ).filter((r): r is NonNullable<typeof r> => r != null);
    const rows = records.map((r) => adapter.toExportRow(r));

    const exportAdapter = filters.columns?.length
      ? {
          ...adapter,
          columns: adapter.columns.filter((c) =>
            filters.columns!.includes(c.key),
          ),
        }
      : adapter;

    const workbook = await buildExportWorkbook(exportAdapter, rows);
    const buffer = await workbookToBuffer(workbook);
    const fileName = `${adapter.sheetName.toLowerCase()}-exportado.xlsx`;

    await recordExportBatch({
      entityType,
      fileName,
      filters,
      rowCount: rows.length,
      userId: user.id,
    });

    return xlsxResponse(buffer, fileName);
  } catch (error) {
    return handleApiError(error);
  }
}
