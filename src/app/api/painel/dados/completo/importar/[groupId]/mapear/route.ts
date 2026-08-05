import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError, ApiInputError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getGroupBatches, runGroupValidation } from "@/lib/dados/full-import";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import {
  EMPTY_CELL_POLICIES,
  IMPORT_MODES,
  type EntityKind,
} from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ groupId: string }> };

const bodySchema = z.object({
  mappings: z.record(z.string(), z.record(z.string(), z.string().nullable())),
  mode: z.enum(IMPORT_MODES),
  emptyCellPolicy: z.enum(EMPTY_CELL_POLICIES).default("IGNORE"),
  confirmClearEmptyFields: z.boolean().optional(),
});

/**
 * POST /api/painel/dados/completo/importar/[groupId]/mapear — mapeamento +
 * modo + política, compartilhados pelas 3 sub-planilhas; dispara a
 * validação em sequência (Clientes -> Processos -> Acordos).
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { groupId } = await params;
    const batches = await getGroupBatches(groupId);
    if (batches.length !== 3) {
      return NextResponse.json(
        { error: "Importação completa não encontrada." },
        { status: 404 },
      );
    }

    const body = bodySchema.parse(await req.json());
    if (
      body.emptyCellPolicy === "CLEAR" &&
      body.confirmClearEmptyFields !== true
    ) {
      return NextResponse.json(
        {
          error:
            'Confirme explicitamente a limpeza de campos vazios ("confirmClearEmptyFields").',
        },
        { status: 400 },
      );
    }

    for (const batch of batches) {
      const mapping = body.mappings[batch.entityType];
      if (!mapping)
        throw new ApiInputError(
          `Mapeamento ausente para a entidade "${batch.entityType}".`,
        );
      await prisma.dataImportBatch.update({
        where: { id: batch.id },
        data: {
          columnMapping: mapping,
          mode: body.mode,
          emptyCellPolicy: body.emptyCellPolicy,
        },
      });
    }

    const runsSync = batches.every(
      (b) => b.totalRows <= SYNC_ROW_LIMIT[b.entityType as EntityKind],
    );
    if (runsSync) {
      await runGroupValidation(groupId);
    } else {
      await prisma.dataImportBatch.updateMany({
        where: { groupId },
        data: { status: "VALIDATING" },
      });
      after(() => runGroupValidation(groupId));
    }

    const updated = await getGroupBatches(groupId);
    return NextResponse.json({ groupId, batches: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
