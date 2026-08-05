import { NextRequest, NextResponse, after } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getGroupBatches, runGroupExecution } from "@/lib/dados/full-import";
import { SYNC_ROW_LIMIT } from "@/lib/dados/limits";
import { fullImportConfirmSchema } from "@/lib/dados/validation";
import type { EntityKind } from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ groupId: string }> };

/**
 * POST /api/painel/dados/completo/importar/[groupId]/confirmar — Etapa 6 da
 * importação completa. `blockOnAnyError` (padrão true) bloqueia tudo se
 * qualquer sub-planilha tiver erro, priorizando segurança/preservação dos
 * dados, como pedido para esse modo especificamente.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const { groupId } = await params;
    const batches = await getGroupBatches(groupId);
    if (batches.length !== 3) {
      return NextResponse.json(
        { error: "Importação completa não encontrada." },
        { status: 404 },
      );
    }
    if (batches.some((b) => b.status !== "VALIDATED")) {
      return NextResponse.json(
        {
          error:
            "Todas as 3 planilhas precisam estar validadas antes de confirmar.",
        },
        { status: 400 },
      );
    }

    const { blockOnAnyError } = fullImportConfirmSchema.parse(
      await req.json().catch(() => ({})),
    );

    const runsSync = batches.every(
      (b) => b.totalRows <= SYNC_ROW_LIMIT[b.entityType as EntityKind],
    );
    if (runsSync) {
      await runGroupExecution(groupId, user.id, blockOnAnyError);
    } else {
      await prisma.dataImportBatch.updateMany({
        where: { groupId },
        data: { status: "PROCESSING", startedAt: new Date() },
      });
      after(() => runGroupExecution(groupId, user.id, blockOnAnyError));
    }

    const updated = await getGroupBatches(groupId);
    return NextResponse.json({ groupId, batches: updated, async: !runsSync });
  } catch (error) {
    return handleApiError(error);
  }
}
