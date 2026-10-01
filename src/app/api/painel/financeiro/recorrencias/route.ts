import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  createFinancialRecurrence,
  listFinancialRecurrences,
} from "@/lib/financeiro/recurrence/repository";
import { RECURRENCE_STATUSES } from "@/lib/financeiro/recurrence/rules";
import { createRecurrenceSchema } from "@/lib/financeiro/recurrence/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro/recorrencias — regras de despesa recorrente do
 * tenant (só leitura; nunca sincroniza — escrita só em POST). */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const statusParam = new URL(req.url).searchParams.get("status");
    const status = RECURRENCE_STATUSES.find((s) => s === statusParam);
    const recurrences = await listFinancialRecurrences(
      prisma,
      tenant.tenantId,
      { status },
    );
    return NextResponse.json({ recurrences });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/financeiro/recorrencias — cria a regra e já gera as
 * ocorrências até o fim de M+2 (mesma transação). */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const body = await req.json();
    const parsed = createRecurrenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const recurrence = await createFinancialRecurrence(prisma, {
      tenantId: tenant.tenantId,
      actorId: user.id,
      data: parsed.data,
    });
    return NextResponse.json({ recurrence }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
