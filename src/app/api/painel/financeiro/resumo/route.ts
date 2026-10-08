import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { computeSummary } from "@/lib/financeiro/finance-repository";
import { financeSummaryQuerySchema } from "@/lib/financeiro/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/financeiro/resumo?from=&to=&clientId= — só os cards do
 * Financeiro (os mesmos `summary` de `GET /financeiro`), sem a lista.
 * Carteira inteira na raiz; `periodo` recortado por vencimento. Cancelados
 * nunca entram. Exige Financeiro › Ver.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");

    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = financeSummaryQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "Filtros inválidos.");
    }

    const { from, to, clientId } = parsed.data;
    const summary = await computeSummary(tenant.tenantId, clientId, from, to);
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error);
  }
}
