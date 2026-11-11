import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  changeLegalActionPipeline,
  getLegalAction,
} from "@/lib/acoes/repository";
import { changeLegalActionPipelineSchema } from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** PATCH — muda a ação de pipeline. Mesma permissão/escopo de mover. 409
 * com `needsStage` quando a etapa atual não existe no destino. */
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
    const parsed = changeLegalActionPipelineSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    const action = await changeLegalActionPipeline(id, parsed.data, user.id);
    return NextResponse.json({ action });
  } catch (error) {
    return handleApiError(error);
  }
}
