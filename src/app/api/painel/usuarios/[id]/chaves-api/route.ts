import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { resolveTenantContext } from "@/lib/tenant/context";
import { createAgentApiKey, listAgentApiKeys } from "@/lib/api-keys/repository";
import { createApiKeySchema } from "@/lib/api-keys/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Só Administrador, no tenant dele (ver `lib/api-keys/repository.ts`). */
async function requireKeyManager() {
  const admin = await requireAdmin();
  const tenant = await resolveTenantContext(admin.id);
  return { tenantId: tenant.tenantId, actorId: admin.id };
}

/**
 * GET /api/painel/usuarios/[id]/chaves-api — chaves do agente de IA (só
 * prefixo, status e datas; o segredo nunca volta).
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const scope = await requireKeyManager();
    const { id } = await params;
    const keys = await listAgentApiKeys(parsePositiveId(id), scope);
    return NextResponse.json({ keys });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/painel/usuarios/[id]/chaves-api — gera uma chave nova. A resposta
 * traz o segredo UMA vez; `no-store` impede que fique em cache de navegador
 * ou proxy.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const scope = await requireKeyManager();
    const { id } = await params;
    const parsed = createApiKeySchema.safeParse(
      await req.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const result = await createAgentApiKey(
      parsePositiveId(id),
      scope,
      parsed.data,
    );
    return NextResponse.json(result, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
