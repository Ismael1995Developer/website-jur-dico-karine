import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  canManageActionStages,
  createLegalActionStage,
  listLegalActionStages,
} from "@/lib/acoes/stage-repository";
import { createLegalActionStageSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requirePermission("actions", "VIEW");
    // Contagem por etapa ignora o escopo do usuário — só para quem gerencia
    // etapas (diálogo de exclusão), nunca para os demais.
    const search = new URL(req.url).searchParams;
    const withCounts =
      search.get("withCounts") === "1" && canManageActionStages(user);
    // ?pipelineId=N → só as etapas daquele fluxo (sem: todas, como antes).
    const pipelineId = Number(search.get("pipelineId")) || undefined;
    return NextResponse.json({
      stages: await listLegalActionStages({ withCounts, pipelineId }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = createLegalActionStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Dados inválidos",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }
    const stage = await createLegalActionStage(parsed.data, user.id);
    return NextResponse.json({ stage }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
