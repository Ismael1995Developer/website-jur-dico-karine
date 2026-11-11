import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  createLegalActionPipeline,
  listActivePipelines,
  listPipelinesForAdmin,
} from "@/lib/acoes/pipeline-repository";
import { canManageActionStages } from "@/lib/acoes/stage-repository";
import { createLegalActionPipelineSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — pipelines ativos (seletor de área). `?all=1` (Admin): inclusive
 * arquivados, com a contagem de ações em andamento. */
export async function GET(req: NextRequest) {
  try {
    const { user } = await requirePermission("actions", "VIEW");
    const all =
      new URL(req.url).searchParams.get("all") === "1" &&
      canManageActionStages(user);
    return NextResponse.json({
      pipelines: all
        ? await listPipelinesForAdmin()
        : await listActivePipelines(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — novo pipeline (nasce com Entrada, Encerrado e Cancelada). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = createLegalActionPipelineSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const pipeline = await createLegalActionPipeline(parsed.data, user.id);
    return NextResponse.json({ pipeline }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
