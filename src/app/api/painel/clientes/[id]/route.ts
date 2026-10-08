import { NextRequest, NextResponse } from "next/server";
import { requireTenant, requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getClient,
  updateClient,
  deleteClient,
} from "@/lib/clientes/client-repository";
import { canAgentUndoOwnClient } from "@/lib/clientes/agent-cleanup";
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

const notFound = () =>
  NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
const forbidden = () =>
  NextResponse.json(
    { error: "Você não tem permissão sobre este cliente." },
    { status: 403 },
  );

/**
 * Permissão + escopo de sempre. `allowAgentUndo`: se a regra normal negar
 * (403), a chave de agente ainda pode excluir/arquivar o cliente que ela
 * mesma criou sem vínculos (ver `canAgentUndoOwnClient`).
 */
async function authorizeClientWrite(
  action: "EDIT" | "DELETE",
  clientId: number,
  allowAgentUndo: boolean,
): Promise<{ userId: number; tenantId: string } | NextResponse> {
  let denial: unknown;
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      action,
    );
    const existing = await getClient(clientId, tenant.tenantId);
    if (!existing) return notFound();
    if (isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx))
      return { userId: user.id, tenantId: tenant.tenantId };
    denial = forbidden();
  } catch (error) {
    if ((error as { status?: unknown })?.status !== 403 || !allowAgentUndo)
      throw error;
    denial = error;
  }
  if (allowAgentUndo) {
    const { user, tenant } = await requireTenant();
    const existing = await getClient(clientId, tenant.tenantId);
    if (!existing) return notFound();
    if (await canAgentUndoOwnClient(user, existing, tenant.tenantId))
      return { userId: user.id, tenantId: tenant.tenantId };
  }
  if (denial instanceof NextResponse) return denial;
  throw denial;
}

/** Corpo que só arquiva (`{ isActive: false }`, nada mais). */
function isArchiveOnly(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  return (
    keys.length === 1 &&
    keys[0] === "isActive" &&
    (body as { isActive: unknown }).isActive === false
  );
}

/** PATCH /api/painel/clientes/[id] — atualiza (inclui inativar/reativar via isActive). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const clientId = parsePositiveId(id, "Cliente");
    const body = await req.json().catch(() => undefined);

    const access = await authorizeClientWrite(
      "EDIT",
      clientId,
      isArchiveOnly(body),
    );
    if (access instanceof NextResponse) return access;

    const parsed = updateClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const client = await updateClient(clientId, access.tenantId, parsed.data);
    return NextResponse.json({ client });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/clientes/[id] — exclusão definitiva (requer clients:DELETE,
 * salvo a chave de agente desfazendo o próprio cadastro sem vínculos). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const clientId = parsePositiveId(id, "Cliente");

    const access = await authorizeClientWrite("DELETE", clientId, true);
    if (access instanceof NextResponse) return access;

    await deleteClient(clientId, access.tenantId, access.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
