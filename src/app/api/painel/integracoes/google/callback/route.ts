import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { exchangeCode, verifyGoogleOAuthState } from "@/lib/integracoes/google";
import { env } from "@/config/env";
import { ADMIN_LOGIN_PATH } from "@/config/painel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const base = env.SITE_URL;

/** GET — callback do OAuth Google: troca o code por refresh token. */
export async function GET(req: NextRequest) {
  try {
    const params = new URL(req.url).searchParams;
    const state = params.get("state");
    const hasValidState = verifyGoogleOAuthState(state);

    if (!hasValidState) {
      await requireAdmin();
    }

    const code = params.get("code");
    if (!code) {
      return NextResponse.redirect(
        new URL("/painel/configuracoes?google=erro", base),
      );
    }
    const ok = await exchangeCode(code);
    return NextResponse.redirect(
      new URL(`/painel/configuracoes?google=${ok ? "ok" : "erro"}`, base),
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.redirect(
        new URL(`${ADMIN_LOGIN_PATH}?google=nao_autenticado`, base),
      );
    }
    return handleApiError(error);
  }
}
