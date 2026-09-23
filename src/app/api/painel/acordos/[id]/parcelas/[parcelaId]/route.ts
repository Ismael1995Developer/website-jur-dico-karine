import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getAgreement,
  updateAgreementInstallment,
} from "@/lib/acordos/repository";
import { updateAgreementInstallmentSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; parcelaId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "EDIT",
    );
    const values = await params;
    const agreementId = parsePositiveId(values.id, "Acordo");
    const installmentId = parsePositiveId(values.parcelaId, "Parcela");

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

    const parsed = updateAgreementInstallmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const installment = await updateAgreementInstallment(
      agreementId,
      installmentId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ installment });
  } catch (error) {
    return handleApiError(error);
  }
}
