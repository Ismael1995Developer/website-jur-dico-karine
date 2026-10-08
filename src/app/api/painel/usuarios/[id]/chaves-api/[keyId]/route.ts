import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resolveTenantContext } from "@/lib/tenant/context";
import { revokeAgentApiKey } from "@/lib/api-keys/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; keyId: string }> };

/**
 * DELETE /api/painel/usuarios/[id]/chaves-api/[keyId] — revoga a chave do
 * agente (definitivo, idempotente; a linha fica para auditoria). Vale na
 * próxima requisição. Só Administrador, no tenant dele.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const tenant = await resolveTenantContext(admin.id);
    const { id, keyId } = await params;
    const apiKey = await revokeAgentApiKey(parsePositiveId(id), keyId, {
      tenantId: tenant.tenantId,
      actorId: admin.id,
    });
    return NextResponse.json({ apiKey });
  } catch (error) {
    return handleApiError(error);
  }
}
