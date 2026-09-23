import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import {
  getProfitabilitySummary,
  getRevenueSeries,
} from "@/lib/rentabilidade/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const parsed = parseRentabilidadeQuery(new URL(req.url));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const [summary, series] = await Promise.all([
      getProfitabilitySummary(parsed.range, parsed.filters, tenant.tenantId),
      getRevenueSeries(parsed.range, parsed.filters, tenant.tenantId),
    ]);
    return NextResponse.json({ summary, series });
  } catch (error) {
    return handleApiError(error);
  }
}
