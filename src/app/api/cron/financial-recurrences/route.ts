/**
 * Geração das despesas recorrentes — POST /api/cron/financial-recurrences
 *
 * Destinado a um agendador externo (cron), mesmo padrão de
 * /api/cron/agenda-reminders e /api/cron/crm-retention: protegido por segredo
 * no header `x-cron-secret` (== CRON_SECRET). Se CRON_SECRET não estiver
 * configurado, a rota fica desativada (503).
 *
 * Gera, por escritório, só os lançamentos que faltam até o fim de M+2.
 * Idempotente: chamadas repetidas não duplicam — 1 execução por dia basta.
 * Escritório com falha não impede os demais; vem contado em `failed`.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sweepFinancialRecurrences } from "@/lib/financeiro/recurrence/sweep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "RECURRENCES_DISABLED" },
      { status: 503 },
    );
  }

  if (request.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  try {
    const result = await sweepFinancialRecurrences(prisma);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[cron/financial-recurrences] erro:", error);
    return NextResponse.json({ ok: false, error: "INTERNAL" }, { status: 500 });
  }
}
