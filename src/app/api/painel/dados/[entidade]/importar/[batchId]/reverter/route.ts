import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { rollbackBatch } from "@/lib/dados/rollback";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/**
 * POST /api/painel/dados/[entidade]/importar/[batchId]/reverter — desfaz um
 * lote. Só ADMIN (`requireImportAccess`), só linhas CRIADAS e só quando o
 * registro não ganhou vínculos depois (ver `rollbackBatch`).
 */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    const batch = await requireBatchForEntity(batchId, entityType);

    if (!["COMPLETED", "COMPLETED_WITH_ERRORS"].includes(batch.status)) {
      return NextResponse.json(
        { error: "Só é possível reverter um lote já concluído." },
        { status: 400 },
      );
    }

    const results = await rollbackBatch(batchId, user.id);
    return NextResponse.json({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
