import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { computeProcessTracking } from "@/lib/dashboard/processual-repository";
import { resolveDashboardPeriod } from "@/lib/dashboard/period";
import { executivePeriodQuerySchema } from "@/lib/dashboard/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/dashboard/processual — "Acompanhamento processual"
 * (?kind=month|quarter|year&year=&month=&quarter=&area=). */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("dashboard", "VIEW");
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = executivePeriodQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Período inválido", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const area = /^[a-z_]{2,40}$/.test(raw.area ?? "") ? raw.area : null;
    const data = await computeProcessTracking(
      resolveDashboardPeriod(parsed.data),
      tenant.tenantId,
      area,
    );
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
