import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getClientFinancialSummary } from "@/lib/financeiro/client-case-receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/clientes/[id]/resultado-financeiro — "Resultado
 * financeiro do cliente" (Épico 07.1): valor recebido em processos, em
 * acordos e o total, nunca contando receita do escritório. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const clientId = parsePositiveId((await params).id, "Cliente");
    const summary = await getClientFinancialSummary(clientId, tenant.tenantId);
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
