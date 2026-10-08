import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { cancelAgreement, getAgreement } from "@/lib/acordos/repository";
import { cancelAgreementSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/acordos/[id]/cancelar — cancela o acordo sem apagar
 * nada: parcelas ainda não recebidas viram canceladas no Financeiro;
 * parcelas já pagas são preservadas. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Acordo");

    const existing = await getAgreement(id, tenant.tenantId);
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

    const parsed = cancelAgreementSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success)
      return invalidInputResponse(
        parsed.error,
        "Informe o motivo do cancelamento (3 a 500 caracteres).",
      );
    const agreement = await cancelAgreement(
      id,
      tenant.tenantId,
      parsed.data.reason,
      user.id,
    );
    return NextResponse.json({ agreement });
  } catch (error) {
    return handleApiError(error);
  }
}
