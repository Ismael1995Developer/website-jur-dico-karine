import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { clientScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import { listClients, createClient } from "@/lib/clientes/client-repository";
import { createClientSchema } from "@/lib/clientes/validation";
import type { ClientType } from "@/lib/clientes/types";
import { isDateKey } from "@/lib/dashboard/date";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/clientes — lista paginada de clientes + filtros + estatísticas. */
export async function GET(req: NextRequest) {
  try {
    // BUG-003: antes bastava estar autenticado (requireAuth) — agora exige
    // clients:VIEW no cargo/override. Fase 1.2: tenant resolvido pelo
    // servidor (nunca aceito do request) + escopo ASSIGNED/DEPARTMENT
    // (Client.responsibleLawyerId, Fase 1.1) finalmente conectado ao RBAC.
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "clients",
      "VIEW",
    );

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || undefined;
    const typeParam = searchParams.get("type");
    const type: ClientType | undefined =
      typeParam === "PF" || typeParam === "PJ" ? typeParam : undefined;
    const statusParam = searchParams.get("status"); // active | inactive
    const isActive =
      statusParam === "active"
        ? true
        : statusParam === "inactive"
          ? false
          : undefined;
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const createdFromParam = searchParams.get("createdFrom") ?? undefined;
    const createdToParam = searchParams.get("createdTo") ?? undefined;
    const createdFrom = isDateKey(createdFromParam)
      ? createdFromParam
      : undefined;
    const createdTo = isDateKey(createdToParam) ? createdToParam : undefined;

    const result = await listClients(
      { q, type, isActive, createdFrom, createdTo, page },
      tenant.tenantId,
      clientScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/clientes — cria um novo cliente. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("clients", "CREATE");
    const body = await req.json();

    const parsed = createClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const client = await createClient(parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
