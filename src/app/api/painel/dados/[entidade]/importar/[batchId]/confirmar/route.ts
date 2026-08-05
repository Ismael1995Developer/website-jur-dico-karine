import { NextRequest, NextResponse, after } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { runExecution } from "@/lib/dados/batch-runner";
import { getImportBatch, setBatchStatus } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/** POST /api/painel/dados/[entidade]/importar/[batchId]/confirmar — Etapa 6: executa de verdade. */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    const batch = await requireBatchForEntity(batchId, entityType);

    if (batch.mode === "VALIDATE_ONLY") {
      return NextResponse.json(
        {
          error:
            'Este lote está no modo "Validar arquivo sem importar" — não pode ser confirmado.',
        },
        { status: 400 },
      );
    }
    if (batch.status !== "VALIDATED") {
      return NextResponse.json(
        {
          error:
            "Este lote ainda não foi validado (ou já foi processado). Rode a validação antes de confirmar.",
        },
        { status: 400 },
      );
    }

    const runsSync =
      batch.totalRows <= SYNC_ROW_LIMIT[entityType as EntityKind];
    if (runsSync) {
      await runExecution(batchId, user.id);
    } else {
      await setBatchStatus(batchId, "PROCESSING", { startedAt: new Date() });
      after(() => runExecution(batchId, user.id));
    }

    const updated = await getImportBatch(batchId);
    return NextResponse.json({ batch: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
