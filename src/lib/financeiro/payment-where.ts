/**
 * Condições de consulta da situação de pagamento — a MESMA regra de
 * `computeEntryStatus` (selo, filtro e indicadores nunca divergem):
 *
 * - quitado: baixa sem valor informado (legado) ou valor pago >= valor;
 * - parcial: baixa com valor pago < valor (o saldo continua em aberto).
 *
 * Compara duas colunas da mesma linha (field reference do Prisma).
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  endOfMonthDateKey,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";

const amountField = () => prisma.financialEntry.fields.amount;

export function fullyPaidWhere(): Prisma.FinancialEntryWhereInput {
  return {
    paidAt: { not: null },
    OR: [{ paidAmount: null }, { paidAmount: { gte: amountField() } }],
  };
}

export function partiallyPaidWhere(): Prisma.FinancialEntryWhereInput {
  return { paidAt: { not: null }, paidAmount: { lt: amountField() } };
}

/** Em aberto = sem baixa OU com baixa parcial. */
export function openBalanceWhere(): Prisma.FinancialEntryWhereInput {
  return { OR: [{ paidAt: null }, partiallyPaidWhere()] };
}

/** Meses à frente (além do atual) em que ocorrência de recorrência entra na
 * carteira "a pagar". As recorrências são lançadas com 12 meses de
 * antecedência; na carteira continuam valendo só até M+2, como antes. */
export const PAYABLE_RECURRENCE_MONTHS = 2;

/** Despesa em aberto que compõe a carteira "a pagar". */
export function payablePortfolioWhere(
  now: Date = new Date(),
): Prisma.FinancialEntryWhereInput {
  const limitKey = endOfMonthDateKey(
    addMonthsToDateKey(
      `${saoPauloDateKey(now).slice(0, 7)}-01`,
      PAYABLE_RECURRENCE_MONTHS,
    ),
  );
  return {
    AND: [
      openBalanceWhere(),
      {
        OR: [
          { recurrenceId: null },
          {
            dueDate: {
              lt: startOfDateOnlyDay(addDaysToDateKey(limitKey, 1)),
            },
          },
        ],
      },
    ],
  };
}
