import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import { prisma } from "@/lib/prisma";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
  xlsxResponse,
} from "@/lib/dados/route-helpers";
import { buildErrorReportWorkbook } from "@/lib/dados/reports";
import { errorOrReviewRowsWhere, type EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** GET /api/painel/dados/[entidade]/importar/[batchId]/relatorio-erros — linhas
 * com erro e linhas importadas para revisar (aviso), mesmas colunas do modelo. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    await requireBatchForEntity(batchId, entityType);
    const adapter = getAdapter(entityType as EntityKind);

    const rows = await prisma.dataImportRow.findMany({
      where: errorOrReviewRowsWhere(batchId),
      orderBy: { rowNumber: "asc" },
    });
    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Este lote não tem linhas com erro nem para revisar." },
        { status: 404 },
      );
    }

    const buffer = await buildErrorReportWorkbook(adapter, rows);
    return xlsxResponse(buffer, `erros-importacao-${batchId}.xlsx`);
  } catch (error) {
    return handleApiError(error);
  }
}
