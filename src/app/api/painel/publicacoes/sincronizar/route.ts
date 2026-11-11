import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { syncSijPublications } from "@/lib/publicacoes/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/painel/publicacoes/sincronizar — "Sincronizar agora" (Admin
 * humano). Mesmo núcleo do cron; execução simultânea volta `SKIPPED`. */
export async function POST() {
  try {
    const user = await requireAdmin();
    const result = await syncSijPublications({
      trigger: "MANUAL",
      actorId: user.id,
    });
    if (
      result.skippedReason === "NOT_CONFIGURED" ||
      result.skippedReason === "PAUSED"
    ) {
      return NextResponse.json(
        { error: result.errorMessage, result },
        { status: 503 },
      );
    }
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
