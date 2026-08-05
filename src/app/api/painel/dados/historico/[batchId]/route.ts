import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ batchId: string }> };

/** GET /api/painel/dados/historico/[batchId]?tipo=importacao|exportacao — detalhe de um item do histórico. */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireImportAccess();
    const batchId = parsePositiveId((await params).batchId, "Lote");
    const tipo =
      new URL(req.url).searchParams.get("tipo") === "exportacao"
        ? "exportacao"
        : "importacao";

    if (tipo === "exportacao") {
      const batch = await prisma.dataExportBatch.findUnique({
        where: { id: batchId },
        include: { user: { select: { name: true } } },
      });
      if (!batch)
        return NextResponse.json(
          { error: "Exportação não encontrada." },
          { status: 404 },
        );
      return NextResponse.json({ tipo, batch });
    }

    const batch = await prisma.dataImportBatch.findUnique({
      where: { id: batchId },
      include: { user: { select: { name: true } } },
    });
    if (!batch)
      return NextResponse.json(
        { error: "Importação não encontrada." },
        { status: 404 },
      );
    return NextResponse.json({ tipo, batch });
  } catch (error) {
    return handleApiError(error);
  }
}
