import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { listEntryPage } from "@/lib/financeiro/finance-repository";
import { listEntriesQuerySchema } from "@/lib/financeiro/validation";
import { toLeanList } from "@/lib/financeiro/agent-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/painel/financeiro/lancamentos — lista enxuta, só leitura, para
 * integrações (GPT do ChatGPT). Mesmos filtros, ordenação estável e cursor
 * de `GET /financeiro`, sem resumo e sem campos internos (ver
 * `agent-view.ts`). Exige Financeiro › Ver.
 */
export async function GET(req: NextRequest) {
  try {
    const { tenant } = await requireTenantPermission("finance", "VIEW");

    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = listEntriesQuerySchema.safeParse(raw);
    if (!parsed.success) {
      return invalidInputResponse(parsed.error, "Filtros inválidos.");
    }

    const page = await listEntryPage(parsed.data, tenant.tenantId);
    return NextResponse.json(toLeanList(page));
  } catch (error) {
    return handleApiError(error);
  }
}
