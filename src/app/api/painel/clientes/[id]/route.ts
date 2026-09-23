import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getClient,
  updateClient,
  deleteClient,
} from "@/lib/clientes/client-repository";
import { updateClientSchema } from "@/lib/clientes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * GET /api/painel/clientes/[id] — detalhe do cliente.
 *
 * Fase 1.2: `getClient` já filtra por tenant — um id de outro tenant vira
 * 404 (nunca 403, para não confirmar a um tenant que o id de outro existe —
 * MULTITENANCY_SECURITY.md). Escopo (SELF/ASSIGNED/DEPARTMENT) checado
 * depois, sobre o registro já confirmado do tenant certo.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      "VIEW",
    );
    const { id } = await params;
    const client = await getClient(
      parsePositiveId(id, "Cliente"),
      tenant.tenantId,
    );
    if (!client) {
      return NextResponse.json(
        { error: "Cliente não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, client.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este cliente." },
        { status: 403 },
      );
    }
    return NextResponse.json({ client });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/clientes/[id] — atualiza (inclui inativar/reativar via isActive). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      "EDIT",
    );
    const { id } = await params;
    const clientId = parsePositiveId(id, "Cliente");
    const body = await req.json();

    const parsed = updateClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const existing = await getClient(clientId, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Cliente não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este cliente." },
        { status: 403 },
      );
    }

    const client = await updateClient(clientId, tenant.tenantId, parsed.data);
    return NextResponse.json({ client });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/clientes/[id] — exclusão definitiva (requer clients:DELETE). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      "DELETE",
    );
    const { id } = await params;
    const clientId = parsePositiveId(id, "Cliente");

    const existing = await getClient(clientId, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Cliente não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este cliente." },
        { status: 403 },
      );
    }

    await deleteClient(clientId, tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
