import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteMarketingInvestment,
  updateMarketingInvestment,
} from "@/lib/marketing/repository";
import { updateMarketingInvestmentSchema } from "@/lib/marketing/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "profitability",
      "VIEW",
    );
    const id = parsePositiveId((await params).id, "Investimento");
    const parsed = updateMarketingInvestmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const investment = await updateMarketingInvestment(
      id,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ investment });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "profitability",
      "VIEW",
    );
    const id = parsePositiveId((await params).id, "Investimento");
    await deleteMarketingInvestment(id, tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
