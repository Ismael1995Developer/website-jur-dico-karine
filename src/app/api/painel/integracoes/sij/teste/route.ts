import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { getSijConfig } from "@/lib/sij/config";
import { fetchSijCases, SijApiError } from "@/lib/sij/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — teste de conexão: UMA consulta pequena (7 dias, 1 item). Não grava
 * nada. Devolve o nome do escritório e o total do período. */
export async function POST() {
  try {
    await requireAdmin();
    const config = getSijConfig();
    if (!config) {
      return NextResponse.json({
        ok: false,
        message: "Token do SIJ não configurado no servidor (SIJ_API_TOKEN).",
      });
    }
    const dateTo = saoPauloDateKey();
    try {
      const response = await fetchSijCases(
        { dateFrom: addDaysToDateKey(dateTo, -7), dateTo, pageSize: 1 },
        config,
        { retryBaseMs: 300 },
      );
      return NextResponse.json({
        ok: true,
        officeName: response.officeName ?? null,
        totalLast7Days: response.pagination.total,
      });
    } catch (error) {
      if (error instanceof SijApiError) {
        return NextResponse.json({ ok: false, message: error.message });
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
