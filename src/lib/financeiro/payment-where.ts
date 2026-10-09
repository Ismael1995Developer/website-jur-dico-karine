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
import { decimalToNumber } from "@/lib/money";
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  endOfMonthDateKey,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { RECURRENCE_HORIZON_MONTHS } from "./horizon";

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

/** Saldo em aberto (valor cheio sem baixa + valor − pago no parcial) por
 * dois aggregates, sem carregar linhas. `where` não pode filtrar
 * `paidAt`/`paidAmount` (são definidos aqui). */
export async function sumOpenBalance(
  where: Prisma.FinancialEntryWhereInput,
): Promise<number> {
  const [unpaid, partial] = await Promise.all([
    prisma.financialEntry.aggregate({
      _sum: { amount: true },
      where: { ...where, paidAt: null },
    }),
    prisma.financialEntry.aggregate({
      _sum: { amount: true, paidAmount: true },
      where: { ...where, ...partiallyPaidWhere() },
    }),
  ]);
  return (
    decimalToNumber(unpaid._sum.amount) +
    Math.max(
      0,
      decimalToNumber(partial._sum.amount) -
        decimalToNumber(partial._sum.paidAmount),
    )
  );
}

/** Primeiro instante DEPOIS do horizonte único das recorrências (fim de M+n,
 * ver `./horizon`). */
export function recurrenceHorizonLimit(
  now: Date = new Date(),
  horizonMonths: number = RECURRENCE_HORIZON_MONTHS,
): Date {
  const limitKey = endOfMonthDateKey(
    addMonthsToDateKey(`${saoPauloDateKey(now).slice(0, 7)}-01`, horizonMonths),
  );
  return startOfDateOnlyDay(addDaysToDateKey(limitKey, 1));
}

/** Ocorrência de recorrência já lançada ALÉM do horizonte e ainda sem baixa
 * — é o "futuro": fica fora do "a pagar" e das despesas do resumo sem
 * período (aparece em `despesasFuturas`). Com baixa (mesmo parcial), já é
 * dinheiro que saiu e conta normalmente. */
export function futureRecurrenceWhere(
  now: Date = new Date(),
): Prisma.FinancialEntryWhereInput {
  return {
    recurrenceId: { not: null },
    paidAt: null,
    dueDate: { gte: recurrenceHorizonLimit(now) },
  };
}

/** Tudo, menos o "futuro" das recorrências. */
export function withinRecurrenceHorizonWhere(
  now: Date = new Date(),
): Prisma.FinancialEntryWhereInput {
  return { NOT: futureRecurrenceWhere(now) };
}

/** Despesa em aberto que compõe a carteira "a pagar". */
export function payablePortfolioWhere(
  now: Date = new Date(),
): Prisma.FinancialEntryWhereInput {
  return { AND: [openBalanceWhere(), withinRecurrenceHorizonWhere(now)] };
}
