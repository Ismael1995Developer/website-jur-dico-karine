import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getImportBatch } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** GET /api/painel/dados/[entidade]/importar/[batchId] — status/progresso (alvo do polling). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    await requireBatchForEntity(batchId, entityType);

    const batch = await getImportBatch(batchId);
    return NextResponse.json({ batch });
  } catch (error) {
    return handleApiError(error);
  }
}
