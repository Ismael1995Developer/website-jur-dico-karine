import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getLegalAction, moveLegalAction } from "@/lib/acoes/repository";
import { moveLegalActionSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("actions", "EDIT");
    const id = parsePositiveId((await params).id, "Ação");

    const existing = await getLegalAction(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Ação não encontrada" },
        { status: 404 },
      );
    }
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, existing.responsibleId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }

    const parsed = moveLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Etapa inválida", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const action = await moveLegalAction(
      id,
      parsed.data.stageId,
      user.id,
      undefined,
      parsed.data.fromStageId,
    );
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}
