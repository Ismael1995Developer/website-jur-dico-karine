/**
 * Importação das publicações do SIJ — POST /api/cron/sij-publications
 *
 * Para um agendador externo (2x/dia, ver docs/infra/CRON.md), mesmo padrão
 * dos demais crons: segredo no header `x-cron-secret` (== CRON_SECRET),
 * comparado em tempo constante. Sem CRON_SECRET ou sem SIJ_API_TOKEN a rota
 * fica desativada (503).
 *
 * Idempotente: repetir não duplica publicação nem sugestão. Falha total ou
 * parcial responde 500 (`ok: false`, mesmo resumo) para o agendador
 * detectar; execução já em andamento responde 200 com `skipped`.
 */

import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { syncSijPublications } from "@/lib/publicacoes/sync";
import { isSijConfigured } from "@/lib/sij/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "SIJ_SYNC_DISABLED" },
      { status: 503 },
    );
  }
  if (!sameSecret(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }
  if (!isSijConfigured()) {
    return NextResponse.json(
      { ok: false, error: "SIJ_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  try {
    const result = await syncSijPublications({ trigger: "CRON" });
    if (result.status === "SKIPPED") {
      return NextResponse.json({ ok: true, ...result });
    }
    const ok = result.status === "OK";
    return NextResponse.json({ ok, ...result }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[cron/sij-publications] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
