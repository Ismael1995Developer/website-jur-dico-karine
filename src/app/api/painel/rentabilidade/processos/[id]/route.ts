import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { getProcessProfitabilityDetail } from "@/lib/rentabilidade/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const id = parsePositiveId((await params).id, "Processo");
    const parsed = parseRentabilidadeQuery(new URL(req.url));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const detail = await getProcessProfitabilityDetail(
      id,
      parsed.range,
      tenant.tenantId,
    );
    if (!detail) {
      return NextResponse.json(
        { error: "Processo não encontrado" },
        { status: 404 },
      );
    }
    return NextResponse.json({ process: detail });
  } catch (error) {
    return handleApiError(error);
  }
}
