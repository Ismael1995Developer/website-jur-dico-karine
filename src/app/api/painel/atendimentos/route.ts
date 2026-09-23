import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { attendanceScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  listAttendances,
  createAttendance,
} from "@/lib/atendimentos/repository";
import { createAttendanceSchema } from "@/lib/atendimentos/validation";
import { isDateKey } from "@/lib/dashboard/date";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/atendimentos — lista de atendimentos (filtros + paginação). */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "attendances",
      "VIEW",
    );
    const { searchParams } = new URL(req.url);
    const clientId = Number(searchParams.get("clientId")) || undefined;
    const area = searchParams.get("area")?.trim() || undefined;
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const fromParam = searchParams.get("from") ?? undefined;
    const toParam = searchParams.get("to") ?? undefined;
    const from = isDateKey(fromParam) ? fromParam : undefined;
    const to = isDateKey(toParam) ? toParam : undefined;

    const result = await listAttendances(
      { clientId, area, from, to, page },
      tenant.tenantId,
      attendanceScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/atendimentos — registra um atendimento (consulta). */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "attendances",
      "CREATE",
    );
    const body = await req.json();

    const parsed = createAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const attendance = await createAttendance(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ attendance }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
