import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { listImportRows } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";
import { ROW_STATUSES, type RowStatus } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** GET /api/painel/dados/[entidade]/importar/[batchId]/linhas — pré-visualização/resultado paginado por linha. */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    await requireBatchForEntity(batchId, entityType);

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const statusParam = searchParams.get("status");
    const status =
      statusParam && (ROW_STATUSES as readonly string[]).includes(statusParam)
        ? (statusParam as RowStatus)
        : undefined;

    const result = await listImportRows(batchId, { page, status });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
