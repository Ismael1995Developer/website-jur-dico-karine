import { NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { getDataQuality } from "@/lib/rentabilidade/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const quality = await getDataQuality(tenant.tenantId);
    return NextResponse.json({ quality });
  } catch (error) {
    return handleApiError(error);
  }
}
