import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  listEntries,
  createEntries,
} from "@/lib/financeiro/finance-repository";
import { createEntrySchema } from "@/lib/financeiro/validation";
import type { EntryListFilters, EntryType } from "@/lib/financeiro/types";
import { isDateKey } from "@/lib/dashboard/date";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/financeiro — lista paginada + filtros + resumo de caixa. */
export async function GET(req: NextRequest) {
  try {
    // BUG-003: RBAC granular (não mais só "é da equipe interna") — quem não
    // tiver finance:VIEW no cargo/override é bloqueado, mesmo sendo staff.
    // Fase 1.2: tenant sempre resolvido no servidor (nunca do request).
    const { tenant } = await requireTenantPermission("finance", "VIEW");

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || undefined;
    const typeParam = searchParams.get("type");
    const type: EntryType | undefined =
      typeParam === "receita" || typeParam === "despesa"
        ? typeParam
        : undefined;
    const statusParam = searchParams.get("status");
    const status: EntryListFilters["status"] =
      statusParam === "pago" ||
      statusParam === "vencido" ||
      statusParam === "pendente" ||
      statusParam === "cancelado" ||
      statusParam === "aberto"
        ? statusParam
        : undefined;
    const clientId = Number(searchParams.get("clientId")) || undefined;
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const fromParam = searchParams.get("from") ?? undefined;
    const toParam = searchParams.get("to") ?? undefined;
    const from = isDateKey(fromParam) ? fromParam : undefined;
    const to = isDateKey(toParam) ? toParam : undefined;

    const result = await listEntries(
      { q, type, status, clientId, from, to, page },
      tenant.tenantId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/financeiro — cria um lançamento avulso ou um título parcelado. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const body = await req.json();

    const parsed = createEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const entries = await createEntries(parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ entries }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
