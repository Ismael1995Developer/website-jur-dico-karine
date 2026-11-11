import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { reorderLegalActionPipelines } from "@/lib/acoes/pipeline-repository";
import { reorderLegalActionPipelinesSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PUT — nova ordem dos pipelines (lista completa dos ativos). */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = reorderLegalActionPipelinesSchema.safeParse(
      await req.json(),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Ordem inválida" }, { status: 400 });
    }
    const pipelines = await reorderLegalActionPipelines(
      parsed.data.pipelineIds,
      user.id,
    );
    return NextResponse.json({ pipelines });
  } catch (error) {
    return handleApiError(error);
  }
}
