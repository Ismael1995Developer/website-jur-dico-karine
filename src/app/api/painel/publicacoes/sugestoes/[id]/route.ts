import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  acceptSuggestion,
  getSuggestionForDecision,
  rejectSuggestion,
  revertSuggestion,
} from "@/lib/publicacoes/repository";
import { suggestionDecisionSchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST — aceitar (move a ação) ou recusar uma sugestão de etapa. Mesma
 * permissão e escopo de mover a ação no Kanban (Ações › Editar). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, scope } = await requirePermission("actions", "EDIT");
    const id = parsePositiveId((await params).id, "Sugestão");
    const parsed = suggestionDecisionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Decisão inválida" }, { status: 400 });
    }

    const suggestion = await getSuggestionForDecision(id);
    const departmentPeerIds =
      scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [];
    if (
      !isOwnerInScope(scope, suggestion.action.responsibleId, {
        userId: user.id,
        departmentPeerIds,
      })
    ) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre esta ação." },
        { status: 403 },
      );
    }

    const result =
      parsed.data.decision === "accept"
        ? await acceptSuggestion(id, user.id)
        : parsed.data.decision === "revert"
          ? await revertSuggestion(id, user.id)
          : await rejectSuggestion(id, user.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
