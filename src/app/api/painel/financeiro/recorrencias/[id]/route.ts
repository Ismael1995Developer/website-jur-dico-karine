import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deleteFinancialRecurrence,
  getFinancialRecurrence,
  updateFinancialRecurrence,
} from "@/lib/financeiro/recurrence/repository";
import { updateRecurrenceSchema } from "@/lib/financeiro/recurrence/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/financeiro/recorrencias/[id] — regra + ocorrências. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const { id } = await params;
    const recurrence = await getFinancialRecurrence(
      prisma,
      tenant.tenantId,
      parsePositiveId(id, "Recorrência"),
    );
    if (!recurrence) {
      return NextResponse.json(
        { error: "Recorrência não encontrada." },
        { status: 404 },
      );
    }
    return NextResponse.json({ recurrence });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/financeiro/recorrencias/[id] — edita a regra e propaga
 * para as ocorrências futuras não pagas e não personalizadas. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const body = await req.json();
    const parsed = updateRecurrenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const recurrence = await updateFinancialRecurrence(prisma, {
      tenantId: tenant.tenantId,
      id: parsePositiveId(id, "Recorrência"),
      actorId: user.id,
      data: parsed.data,
    });
    return NextResponse.json({ recurrence });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/financeiro/recorrencias/[id] — só regra que nunca
 * gerou lançamento; caso contrário 409 ("Encerre a recorrência"). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "DELETE");
    const { id } = await params;
    await deleteFinancialRecurrence(prisma, {
      tenantId: tenant.tenantId,
      id: parsePositiveId(id, "Recorrência"),
      actorId: user.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
