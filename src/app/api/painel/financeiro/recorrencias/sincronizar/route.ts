import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import { syncFinancialRecurrences } from "@/lib/financeiro/recurrence/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/painel/financeiro/recorrencias/sincronizar — gera as ocorrências
 * faltantes das regras ATIVAS do tenant até o fim do horizonte único
 * (M+2 por padrão, ver `@/lib/financeiro/horizon`). Nunca apaga nem cancela
 * nada. Idempotente (pode ser chamada várias vezes). Cria lançamentos → exige finance:CREATE; quem só
 * tem finance:VIEW recebe 403. A tela do Financeiro chama esta rota uma vez
 * por dia ao abrir (enquanto não houver cron agendado).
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
