/**
 * Gerador de parcelas de um título financeiro — função pura, sem banco.
 * Divide o valor em N parcelas (2 casas), ajustando a última para a soma fechar
 * exatamente, e distribui vencimentos mensais. Testado.
 *
 * Vencimento é DATE-ONLY (src/lib/datas.ts): cada parcela nasce ao meio-dia
 * de São Paulo do seu dia civil. Antes, `new Date(y, m, d)` usava o fuso do
 * servidor — em produção (UTC) a parcela de 01/10 era gravada à 00:00Z e
 * aparecia como 30/09 em São Paulo.
 */

import {
  addMonthsToDateKey,
  dateOnlyKey,
  toDateOnlyInstant,
} from "@/lib/datas";

export interface Installment {
  number: number;
  amount: number;
  dueDate: Date;
}

export interface InstallmentPlan {
  total: number;
  count: number;
  firstDueDate: Date | string;
}

/** Soma `months` meses a um vencimento (date-only), preservando o dia-base
 * e ajustando fim de mês (31/01 + 1 = 28/02). Devolve o meio-dia de SP. */
export function addMonths(base: Date | string, months: number): Date {
  const key = dateOnlyKey(base);
  if (!key) throw new RangeError(`Data inválida: ${String(base)}`);
  return toDateOnlyInstant(addMonthsToDateKey(key, months));
}

export function generateInstallments(plan: InstallmentPlan): Installment[] {
  const count = Math.max(1, Math.floor(plan.count));
  const totalCents = Math.round(plan.total * 100);
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count; // sobra de centavos (vai na última)

  const result: Installment[] = [];
  for (let i = 0; i < count; i++) {
    const cents = i === count - 1 ? base + remainder : base;
    result.push({
      number: i + 1,
      amount: cents / 100,
      // Sempre a partir da 1ª parcela (nunca da anterior): 31/01 → 28/02 →
      // 31/03, sem o dia-base "encolher" depois de fevereiro.
      dueDate: addMonths(plan.firstDueDate, i),
    });
  }
  return result;
}
