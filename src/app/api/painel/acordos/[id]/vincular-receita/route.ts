import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { getAgreement, linkExistingRevenue } from "@/lib/acordos/repository";
import { linkExistingRevenueSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/acordos/[id]/vincular-receita — liga uma receita já
 * lançada ao acordo, sem criar outro lançamento. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "EDIT",
    );
    const agreementId = parsePositiveId((await params).id, "Acordo");
    const existing = await getAgreement(agreementId, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => undefined);
    const parsed = linkExistingRevenueSchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, { input: body });

    const installment = await linkExistingRevenue(
      agreementId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ installment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
