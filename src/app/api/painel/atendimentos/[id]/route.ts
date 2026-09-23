import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { getAttendance, deleteAttendance } from "@/lib/atendimentos/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/atendimentos/[id] — um atendimento (com respostas). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "attendances",
      "VIEW",
    );
    const { id } = await params;
    const attendance = await getAttendance(Number(id), tenant.tenantId);
    if (!attendance) {
      return NextResponse.json(
        { error: "Atendimento não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, attendance.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este atendimento." },
        { status: 403 },
      );
    }
    return NextResponse.json({ attendance });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/painel/atendimentos/[id] — exclui o registro.
 *
 * Antes exigia `requireAdmin()` (só ADMIN legado), depois `requirePermission`
 * sem checagem de escopo (Attendance não tinha campo de responsável real —
 * ver docs/FASE_2_CORRECOES.md). Fase 1.1 adicionou `responsibleLawyerId`;
 * Fase 1.2 conecta ao RBAC aqui também, mesmo padrão de GET acima.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "attendances",
      "DELETE",
    );
    const { id } = await params;
    const existing = await getAttendance(Number(id), tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Atendimento não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este atendimento." },
        { status: 403 },
      );
    }
    await deleteAttendance(Number(id), tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
