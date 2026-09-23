import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { parseRentabilidadeQuery } from "@/lib/rentabilidade/query-params";
import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { getMetaCampaignDrillDown } from "@/lib/marketing/meta-campaign-drilldown";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — Ad Set/Ad de uma campanha, no período do filtro (Épico 27). */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { tenant } = await requireTenantPermission("profitability", "VIEW");
    const { id } = await params;
    const campaignId = Number(id);
    if (!Number.isInteger(campaignId) || campaignId <= 0) {
      return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    }

    const url = new URL(req.url);
    const level = url.searchParams.get("level");
    if (level !== "adset" && level !== "ad") {
      return NextResponse.json(
        { error: "level deve ser 'adset' ou 'ad'" },
        { status: 400 },
      );
    }

    const parsed = parseRentabilidadeQuery(url);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const since = dateKeyInSaoPaulo(parsed.range.start);
    // range.end é exclusivo; a Meta espera "until" inclusivo.
    const until = dateKeyInSaoPaulo(
      new Date(parsed.range.end.getTime() - 86_400_000),
    );

    const rows = await getMetaCampaignDrillDown(
      campaignId,
      tenant.tenantId,
      level,
      since,
      until,
    );
    return NextResponse.json({ rows });
  } catch (error) {
    return handleApiError(error);
  }
}
