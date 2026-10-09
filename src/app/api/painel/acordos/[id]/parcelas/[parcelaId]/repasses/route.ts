import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { getAgreement } from "@/lib/acordos/repository";
import { createInstallmentPartnerPayout } from "@/lib/acordos/partner-payout";
import { installmentPartnerPayoutSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; parcelaId: string }> };

/** Baixa do repasse ao parceiro sobre uma parcela recebida.
 * Body: { partnerId, paidAt, amount?, paymentMethod?, notes?, confirm? }.
 * Sem `amount`, repassa todo o saldo devido ao parceiro nesta parcela. */
export async function POST(req: NextRequest, { params }: Params) {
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

    const body = await req.json().catch(() => undefined);
    const parsed = installmentPartnerPayoutSchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, { input: body });
    const payout = await createInstallmentPartnerPayout({
      agreementId,
      installmentId,
      tenantId: tenant.tenantId,
      input: parsed.data,
      actorId: user.id,
    });
    return NextResponse.json({ payout }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
