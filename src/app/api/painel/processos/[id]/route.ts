import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  getProcessDetail,
  updateProcess,
  deleteProcess,
} from "@/lib/processos/process-repository";
import { updateProcessSchema } from "@/lib/processos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id] — ficha completa (com prazos e audiências). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );
    const { id } = await params;
    const process = await getProcessDetail(Number(id), tenant.tenantId);
    if (!process) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, process.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/processos/[id] — atualiza a ficha (inclui status/arquivar). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "EDIT",
    );
    const { id } = await params;
    const body = await req.json();

    const parsed = updateProcessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const existing = await getProcessDetail(Number(id), tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    const process = await updateProcess(
      Number(id),
      tenant.tenantId,
      parsed.data,
    );
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id] — exclusão definitiva. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "DELETE",
    );
    const { id } = await params;

    const existing = await getProcessDetail(Number(id), tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    await deleteProcess(Number(id), tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
