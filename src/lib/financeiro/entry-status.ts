/**
 * Status derivado de um lançamento financeiro — função pura, sem banco.
 * Não é persistido: calculado a partir de `paidAt`/`dueDate`.
 */

import { dateOnlyKey, saoPauloDateKey, startOfDateOnlyDay } from "@/lib/datas";

export type EntryStatus = "pago" | "vencido" | "pendente" | "cancelado";

/**
 * - `pago` se houver `paidAt`;
 * - `vencido` se o DIA do vencimento já passou em São Paulo;
 * - `pendente` caso contrário (vence hoje ou no futuro).
 *
 * `dueDate` é date-only (dia civil — ver src/lib/datas.ts) e "hoje" é o dia
 * civil de São Paulo, nunca o do servidor: em produção (UTC) um título que
 * vence hoje virava "vencido" às 21:00 de SP, quando o UTC já é amanhã.
 */
export function computeEntryStatus(
  dueDate: Date | string,
  paidAt?: Date | string | null,
  now: Date = new Date(),
  canceledAt?: Date | string | null,
): EntryStatus {
  if (canceledAt) return "cancelado";
  if (paidAt) return "pago";
  const due = dateOnlyKey(dueDate);
  if (!due) return "pendente";
  return due < saoPauloDateKey(now) ? "vencido" : "pendente";
}

/** Limite de "vencido" para consultas: `dueDate < limite` ⇔ o dia civil do
 * vencimento é anterior a hoje em São Paulo — a MESMA regra de
 * `computeEntryStatus`, para selo, filtro e indicadores nunca divergirem. */
export function overdueDueDateLimit(now: Date = new Date()): Date {
  return startOfDateOnlyDay(saoPauloDateKey(now));
}
