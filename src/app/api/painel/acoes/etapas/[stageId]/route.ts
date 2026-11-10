import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteLegalActionStage,
  updateLegalActionStage,
} from "@/lib/acoes/stage-repository";
import {
  deleteLegalActionStageSchema,
  updateLegalActionStageSchema,
} from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ stageId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const parsed = updateLegalActionStageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Dados inválidos",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }
    const stage = await updateLegalActionStage(
      parsePositiveId((await params).stageId, "Etapa"),
      parsed.data,
      user.id,
    );
    return NextResponse.json({ stage });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exclusão = desativação, com transferência obrigatória das ações
 * (`?transferTo=<id>`) quando a etapa não está vazia. */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const parsed = deleteLegalActionStageSchema.safeParse({
      transferToStageId:
        new URL(req.url).searchParams.get("transferTo") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Etapa de destino inválida", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const result = await deleteLegalActionStage(
      parsePositiveId((await params).stageId, "Etapa"),
      parsed.data.transferToStageId,
      user.id,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
