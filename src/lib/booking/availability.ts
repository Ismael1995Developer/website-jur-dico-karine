/**
 * Disponibilidade do agendamento público (site) — usada tanto pelo GET de
 * consulta quanto pelo POST de criação (BUG-012/BUG-017), para as duas
 * rotas aplicarem exatamente a mesma regra. Vive fora de `route.ts` porque
 * Next.js só permite que arquivos de rota exportem handlers HTTP/config
 * (GET/POST/dynamic/...) — qualquer outro export quebra o typecheck do
 * App Router.
 */

import { prisma } from "@/lib/prisma";
import { dateKeyInSaoPaulo, addDaysToDateKey } from "@/lib/dashboard/date";

/** "YYYY-MM-DD..." ancorado ao meio-dia de Brasília: o dia da semana não
 * muda com o fuso do servidor. */
export function parseBrazilDate(value: string): Date {
  const date = value.slice(0, 10);
  return new Date(`${date}T12:00:00-03:00`);
}

export const ALL_TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
  "18:00",
];

const MAX_DAYS_AHEAD = 90;

/**
 * BUG-012: antes sempre devolvia `[]` (comentário no próprio código dizia
 * "simulação"), então a UI anunciava todo horário como livre mesmo com
 * agendamentos reais no banco. Considera só NOVO/CONFIRMADO — CANCELADO
 * libera o horário de volta.
 */
export async function getBookedSlots(
  date: string,
  lawyerId?: number,
): Promise<string[]> {
  if (!lawyerId) return [];
  const bookings = await prisma.booking.findMany({
    where: {
      preferredDate: date,
      lawyerId,
      status: { in: ["NOVO", "CONFIRMADO"] },
    },
    select: { preferredTime: true },
  });
  return bookings.map((b) => b.preferredTime);
}

/**
 * Verifica se uma data (YYYY-MM-DD) está disponível: dia útil, não é
 * passado, dentro da janela de 90 dias — tudo em data CIVIL de São Paulo,
 * nunca por getters locais do processo (mesma causa raiz do BUG-005: um
 * container sem `TZ` configurado leria o dia errado perto da meia-noite).
 */
export function isDateAvailable(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;

  const todayKey = dateKeyInSaoPaulo();
  if (dateKey < todayKey) return false;

  const maxKey = addDaysToDateKey(todayKey, MAX_DAYS_AHEAD);
  if (dateKey > maxKey) return false;

  // Âncora ao meio-dia -03:00 (parseBrazilDate) antes de perguntar o dia da
  // semana via getUTCDay — imune ao TZ do processo, mesmo princípio do
  // BUG-005 (meia-noite UTC pode cair no dia civil errado).
  const dow = parseBrazilDate(dateKey).getUTCDay();
  if (dow === 0 || dow === 6) return false;

  return true;
}
