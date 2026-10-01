import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { financeOverviewQuerySchema } from "@/lib/financeiro/overview";
import { getFinanceOverview } from "@/lib/financeiro/overview-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/financeiro/visao-geral?from=YYYY-MM-DD&to=YYYY-MM-DD —
 * Visão Geral da aba Financeiro (F4A). Somente leitura; exige finance:VIEW;
 * tenant sempre o resolvido no servidor. Mesmo contrato de período do
 * Financeiro (`from`/`to` inclusivos — PeriodFilter), aqui obrigatórios.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const { searchParams } = new URL(req.url);
    const parsed = financeOverviewQuerySchema.safeParse({
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Período inválido.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const overview = await getFinanceOverview(prisma, {
      tenantId: tenant.tenantId,
      ...parsed.data,
    });
    return NextResponse.json({ overview });
  } catch (error) {
    return handleApiError(error);
  }
}
