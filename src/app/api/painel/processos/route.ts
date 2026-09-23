import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { processScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError } from "@/lib/api";
import {
  listProcesses,
  createProcess,
} from "@/lib/processos/process-repository";
import { createProcessSchema } from "@/lib/processos/validation";
import { isDateKey } from "@/lib/dashboard/date";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/processos — lista paginada + filtros + estatísticas. */
export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "VIEW",
    );

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || undefined;
    const clientId = Number(searchParams.get("clientId")) || undefined;
    const area = searchParams.get("area")?.trim() || undefined;
    const status = searchParams.get("status")?.trim() || undefined;
    const excludeArchived = searchParams.get("excludeArchived") === "1";
    const tagIdsParam = searchParams.get("tagIds");
    const tagIds = tagIdsParam
      ? tagIdsParam
          .split(",")
          .map((v) => Number(v))
          .filter((v) => Number.isInteger(v) && v > 0)
      : undefined;
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const createdFromParam = searchParams.get("createdFrom") ?? undefined;
    const createdToParam = searchParams.get("createdTo") ?? undefined;
    const createdFrom = isDateKey(createdFromParam)
      ? createdFromParam
      : undefined;
    const createdTo = isDateKey(createdToParam) ? createdToParam : undefined;

    const result = await listProcesses(
      {
        q,
        clientId,
        area,
        status,
        excludeArchived,
        tagIds,
        createdFrom,
        createdTo,
        page,
      },
      tenant.tenantId,
      processScopeWhere(scope, scopeCtx),
    );
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/processos — cria um processo. */
export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "processes",
      "CREATE",
    );
    const body = await req.json();

    const parsed = createProcessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const process = await createProcess(parsed.data, tenant.tenantId, user.id);
    return NextResponse.json({ process }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
