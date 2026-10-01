import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { syncFinancialRecurrences } from "@/lib/financeiro/recurrence/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/painel/financeiro/recorrencias/sincronizar — gera as ocorrências
 * faltantes das regras ATIVAS do tenant até o fim de M+2. Idempotente (pode
 * ser chamada várias vezes). Cria lançamentos → exige finance:CREATE; quem só
 * tem finance:VIEW recebe 403.
 */
export async function POST() {
  try {
    const { tenant } = await requireTenantPermission("finance", "CREATE");
    const result = await syncFinancialRecurrences(prisma, {
      tenantId: tenant.tenantId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
