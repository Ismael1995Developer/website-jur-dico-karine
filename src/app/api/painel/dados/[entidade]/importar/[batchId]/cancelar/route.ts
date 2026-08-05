import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getImportBatch, setBatchStatus } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** POST /api/painel/dados/[entidade]/importar/[batchId]/cancelar — cancelamento cooperativo de um lote em segundo plano. */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    const batch = await requireBatchForEntity(batchId, entityType);

    if (
      batch.status !== "PROCESSING" &&
      batch.status !== "VALIDATING" &&
      batch.status !== "PENDING"
    ) {
      return NextResponse.json(
        {
          error:
            "Este lote já está num estado final e não pode mais ser cancelado.",
        },
        { status: 400 },
      );
    }

    await setBatchStatus(batchId, "CANCELED", { finishedAt: new Date() });
    const updated = await getImportBatch(batchId);
    return NextResponse.json({ batch: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
