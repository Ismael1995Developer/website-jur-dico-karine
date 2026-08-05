import { NextRequest, NextResponse, after } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { runValidation } from "@/lib/dados/batch-runner";
import { getImportBatch } from "@/lib/dados/repository";
import {
  parseBatchId,
  requireBatchForEntity,
  resolveEntityFromSlug,
} from "@/lib/dados/route-helpers";
import { mapearBodySchema } from "@/lib/dados/validation";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import { prisma } from "@/lib/prisma";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string; batchId: string }> };

/**
 * POST /api/painel/dados/[entidade]/importar/[batchId]/mapear — Etapas 3+4:
 * salva o mapeamento de colunas + modo + política de célula vazia e dispara
 * a validação (pré-visualização). Roda em segundo plano quando o arquivo é
 * grande, para não travar a requisição.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { entidade, batchId: batchIdParam } = await params;
    const entityType = resolveEntityFromSlug(entidade);
    const batchId = parseBatchId(batchIdParam);
    const batch = await requireBatchForEntity(batchId, entityType);

    const body = mapearBodySchema.parse(await req.json());
    if (
      body.emptyCellPolicy === "CLEAR" &&
      body.confirmClearEmptyFields !== true
    ) {
      return NextResponse.json(
        {
          error:
            'Confirme explicitamente a limpeza de campos vazios: campos em branco na planilha vão APAGAR os dados atuais. Marque "confirmClearEmptyFields".',
        },
        { status: 400 },
      );
    }

    await prisma.dataImportBatch.update({
      where: { id: batchId },
      data: {
        columnMapping: body.mapping,
        mode: body.mode,
        emptyCellPolicy: body.emptyCellPolicy,
      },
    });

    const runsSync =
      batch.totalRows <= SYNC_ROW_LIMIT[entityType as EntityKind];
    if (runsSync) {
      await runValidation(batchId);
    } else {
      await prisma.dataImportBatch.update({
        where: { id: batchId },
        data: { status: "VALIDATING" },
      });
      after(() => runValidation(batchId));
    }

    const updated = await getImportBatch(batchId);
    return NextResponse.json({ batch: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
