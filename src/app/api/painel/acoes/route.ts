import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDepartmentPeerIds } from "@/lib/permissions/repository";
import {
  legalActionScopeWhere,
  type ScopeContext,
} from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { resolveTenantContext } from "@/lib/tenant/context";
import { createLegalAction, listLegalActions } from "@/lib/acoes/repository";
import { canManageActionStages } from "@/lib/acoes/stage-repository";
import {
  createLegalActionSchema,
  legalActionFiltersSchema,
} from "@/lib/acoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, scope } = await requirePermission("actions", "VIEW");
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = legalActionFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const ctx: ScopeContext = {
      userId: user.id,
      departmentPeerIds:
        scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [],
    };
    return NextResponse.json({
      ...(await listLegalActions(
        parsed.data,
        legalActionScopeWhere(scope, ctx),
      )),
      canManageStages: canManageActionStages(user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requirePermission("actions", "CREATE");
    const parsed = createLegalActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    // Grava o escritório da ação (antes ficava nulo e o Dashboard não a
    // contava). Tolerante: sem workspace resolvível, cria como antes.
    const tenantId = await resolveTenantContext(user.id, {
      pinnedTenantId: user.apiKeyTenantId,
    })
      .then((tenant) => tenant.tenantId)
      .catch(() => null);
    const action = await createLegalAction(parsed.data, user.id, undefined, {
      tenantId,
    });
    return NextResponse.json({ action }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
