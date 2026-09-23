import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import {
  getAcquisitionFunnel,
  getLeadSourcePerformance,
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
    const [sources, funnel] = await Promise.all([
      getLeadSourcePerformance(parsed.range, tenant.tenantId),
      getAcquisitionFunnel(parsed.range, tenant.tenantId),
    ]);
    return NextResponse.json({ sources, funnel });
  } catch (error) {
    return handleApiError(error);
  }
}
