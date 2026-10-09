import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import {
  getEntry,
  updateEntry,
  deleteEntry,
  deleteTitle,
} from "@/lib/financeiro/finance-repository";
import {
  FINANCE_FIELD_HINTS,
  updateEntrySchema,
} from "@/lib/financeiro/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/financeiro/[id] — lançamento + parcelas do título (se houver). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");
    const { id } = await params;
    const result = await getEntry(
      parsePositiveId(id, "Lançamento"),
      tenant.tenantId,
    );
    if (!result) {
      return NextResponse.json(
        { error: "Lançamento não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/financeiro/[id] — edita ou dá baixa/reabre (via `paid`;
 * `paidAmount` menor que o valor = parcial). Cancelar (`canceled`) preserva
 * a baixa original. Campo desconhecido: 400. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "EDIT");
    const { id } = await params;
    const body = await req.json().catch(() => undefined);

    const parsed = updateEntrySchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, {
        input: body,
        hints: FINANCE_FIELD_HINTS,
      });

    const entry = await updateEntry(
      parsePositiveId(id, "Lançamento"),
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ entry });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/painel/financeiro/[id] — exclui o lançamento (requer
 * finance:DELETE — ADMIN sempre passa; outros cargos só se o template/
 * override conceder essa ação explicitamente).
 * `?scope=title` exclui todas as parcelas do título.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("finance", "DELETE");
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    if (searchParams.get("scope") === "title") {
      await deleteTitle(
        parsePositiveId(id, "Lançamento"),
        tenant.tenantId,
        user.id,
      );
    } else {
      await deleteEntry(
        parsePositiveId(id, "Lançamento"),
        tenant.tenantId,
        user.id,
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
