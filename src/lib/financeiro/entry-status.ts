/**
 * Status derivado de um lançamento financeiro — função pura, sem banco.
 * Não é persistido: calculado a partir de `paidAt`/`paidAmount`/`dueDate`.
 */

import { dateOnlyKey, saoPauloDateKey, startOfDateOnlyDay } from "@/lib/datas";

export type EntryStatus =
  | "pago"
  | "parcial"
  | "vencido"
  | "pendente"
  | "cancelado";

type Money = number | { toString(): string } | null | undefined;

/** Tolerância de arredondamento (meio centavo) nas comparações de valor. */
const CENT_TOLERANCE = 0.005;

const toNumber = (value: Money): number | null =>
  value == null ? null : Number(value.toString());

/** Baixa com valor pago MENOR que o valor do lançamento. Sem `paidAmount`
 * (baixa antiga sem valor informado) conta como pago integral — a mesma
 * regra de todos os agregados (`paidAmount ?? amount`). */
export function isPartialPayment(
  amount: Money,
  paidAt: Date | string | null | undefined,
  paidAmount: Money,
): boolean {
  if (!paidAt) return false;
  const total = toNumber(amount);
  const paid = toNumber(paidAmount);
  if (total == null || paid == null) return false;
  return paid < total - CENT_TOLERANCE;
}

/** Quanto falta receber/pagar: valor inteiro se em aberto, a diferença se
 * parcial, 0 se pago ou cancelado. */
export function remainingAmount(entry: {
  amount: Money;
  paidAt?: Date | string | null;
  paidAmount?: Money;
  canceledAt?: Date | string | null;
}): number {
  if (entry.canceledAt) return 0;
  const total = toNumber(entry.amount) ?? 0;
  if (!entry.paidAt) return total;
  const paid = toNumber(entry.paidAmount);
  if (paid == null) return 0;
  return Math.max(0, Math.round((total - paid) * 100) / 100);
}

/**
 * - `cancelado` se houver `canceledAt`;
 * - `parcial` se houver baixa com valor pago menor que o valor (só quando
 *   `amounts` é informado);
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
  amounts?: { amount: Money; paidAmount: Money },
): EntryStatus {
  if (canceledAt) return "cancelado";
  if (paidAt) {
    return amounts &&
      isPartialPayment(amounts.amount, paidAt, amounts.paidAmount)
      ? "parcial"
      : "pago";
  }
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
