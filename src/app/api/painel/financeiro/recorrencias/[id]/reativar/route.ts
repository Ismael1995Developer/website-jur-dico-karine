import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resumeFinancialRecurrence } from "@/lib/financeiro/recurrence/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/financeiro/recorrencias/[id]/reativar — reativa a regra pausada (reabre só o que a pausa cancelou; gera os futuros até M+2, sem preencher o período da pausa). */
export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const recurrence = await resumeFinancialRecurrence(prisma, {
      tenantId: tenant.tenantId,
      id: parsePositiveId(id, "Recorrência"),
      actorId: user.id,
    });
    return NextResponse.json({ recurrence });
  } catch (error) {
    return handleApiError(error);
  }
}
