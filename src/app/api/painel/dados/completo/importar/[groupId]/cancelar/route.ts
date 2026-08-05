import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { getGroupBatches } from "@/lib/dados/full-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ groupId: string }> };

/** POST /api/painel/dados/completo/importar/[groupId]/cancelar — cancela os sub-lotes ainda não terminais. */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const { groupId } = await params;
    const batches = await getGroupBatches(groupId);
    if (batches.length === 0) {
      return NextResponse.json(
        { error: "Importação completa não encontrada." },
        { status: 404 },
      );
    }

    await prisma.dataImportBatch.updateMany({
      where: {
        groupId,
        status: { in: ["PENDING", "VALIDATING", "PROCESSING"] },
      },
      data: { status: "CANCELED", finishedAt: new Date() },
    });

    const updated = await getGroupBatches(groupId);
    return NextResponse.json({ groupId, batches: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
