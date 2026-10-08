import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { parseBrazilDate } from "@/lib/acordos/status";
import {
  createMarketingInvestment,
  listMarketingInvestments,
} from "@/lib/marketing/repository";
import {
  createMarketingInvestmentSchema,
  marketingInvestmentFiltersSchema,
} from "@/lib/marketing/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const url = new URL(req.url);
    const raw = Object.fromEntries(url.searchParams.entries());
    const parsed = marketingInvestmentFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const investments = await listMarketingInvestments(tenant.tenantId, {
      from: parsed.data.from ? parseBrazilDate(parsed.data.from) : undefined,
      to: parsed.data.to ? parseBrazilDate(parsed.data.to) : undefined,
      channel: parsed.data.channel,
    });
    return NextResponse.json({ investments });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Exige Marketing & Aquisição › Criar. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "marketing",
      "CREATE",
    );
    const parsed = createMarketingInvestmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const investment = await createMarketingInvestment(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ investment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
