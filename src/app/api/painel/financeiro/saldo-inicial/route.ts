import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  getOpeningBalance,
  openingBalanceSchema,
  saveOpeningBalance,
} from "@/lib/financeiro/opening-balance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro/saldo-inicial — o saldo do tenant, ou null. */
export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const openingBalance = await getOpeningBalance(tenant.tenantId);
    return NextResponse.json({ openingBalance });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT /api/painel/financeiro/saldo-inicial — cria ou substitui o único saldo. */
export async function PUT(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const body = await req.json().catch(() => undefined);
    const parsed = openingBalanceSchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, { input: body });
    const openingBalance = await saveOpeningBalance(
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ openingBalance });
  } catch (error) {
    return handleApiError(error);
  }
}
