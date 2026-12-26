import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { isGoogleConnected } from "@/lib/integracoes/google";
import { syncBookingsToGoogle } from "@/lib/agendamentos/google-agenda";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — sincroniza os agendamentos confirmados do site com o Google
 * Agenda. Idempotente: atualiza os eventos já criados em vez de duplicar.
 */
export async function POST() {
  try {
    await requireAdmin();
    if (!(await isGoogleConnected())) {
      return NextResponse.json(
        { error: "Google Agenda não conectado." },
        { status: 400 },
      );
    }
    const result = await syncBookingsToGoogle();
    return NextResponse.json({
      ...result,
      created: result.created + result.updated, // compat: total sincronizado
    });
  } catch (error) {
    return handleApiError(error);
  }
}
