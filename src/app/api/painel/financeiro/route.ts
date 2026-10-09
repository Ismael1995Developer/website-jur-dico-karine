import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import {
  listEntries,
  createEntries,
} from "@/lib/financeiro/finance-repository";
import {
  createEntrySchema,
  FINANCE_FIELD_HINTS,
  listEntriesQuerySchema,
} from "@/lib/financeiro/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/financeiro — lista paginada + filtros + resumo de caixa.
 *
 * Ordenação estável (`sort` + `order`, sempre com desempate por id).
 * Paginação por `page`/`pageSize` ou por `cursor` (devolvido em
 * `nextCursor`). `includeCanceled=false` exclui cancelados. Parâmetro
 * desconhecido ou inválido: 400.
 */
export async function GET(req: NextRequest) {
  try {
    // BUG-003: RBAC granular (não mais só "é da equipe interna") — quem não
    // tiver finance:VIEW no cargo/override é bloqueado, mesmo sendo staff.
    // Fase 1.2: tenant sempre resolvido no servidor (nunca do request).
    const { tenant } = await requireTenantPermission("finance", "VIEW");

    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = listEntriesQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "Filtros inválidos.");
    }

    const result = await listEntries(parsed.data, tenant.tenantId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/painel/financeiro — cria um lançamento avulso ou um título
 * parcelado. Avulso pode nascer pago/parcial (`status`, `paidAt`,
 * `paidAmount`). Avisos (data fora da faixa, parceiro, duplicidade) voltam
 * como 409 `CONFIRMATION_REQUIRED` — reenviar com `confirm: [códigos]`.
 */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "CREATE");
    const body = await req.json().catch(() => undefined);

    const parsed = createEntrySchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, {
        input: body,
        hints: FINANCE_FIELD_HINTS,
      });

    const entries = await createEntries(parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ entries }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
