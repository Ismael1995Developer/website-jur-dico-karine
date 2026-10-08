/**
 * Detecção de parcelamento duplicado — função pura.
 *
 * Um parcelamento novo "bate" com um existente do MESMO cliente quando, em
 * ao menos um mês, os dois têm parcela de mesmo valor (±1 centavo). Foi o
 * caso da Milena: dois títulos de R$ 800 de dezembro a junho. Não bloqueia —
 * vira aviso `DUPLICATE_PLAN`, que o usuário pode confirmar (dois contratos
 * iguais no mesmo período podem ser legítimos).
 */

import type { ConfirmationWarning } from "./confirmations";

export interface PlanInstallment {
  amount: number;
  /** Dia civil "YYYY-MM-DD". */
  dueDate: string;
}

export interface ExistingPlan {
  /** installmentGroupId (ou id do acordo) — identifica o título. */
  key: string;
  description: string;
  installments: PlanInstallment[];
}

export interface DuplicateMatch {
  key: string;
  description: string;
  months: string[];
  amount: number;
}

const SAME_AMOUNT = 0.01;
const monthOf = (dueDate: string) => dueDate.slice(0, 7);

export function findDuplicatePlans(
  candidate: PlanInstallment[],
  existing: ExistingPlan[],
): DuplicateMatch[] {
  const byMonth = new Map<string, number[]>();
  for (const item of candidate) {
    const month = monthOf(item.dueDate);
    byMonth.set(month, [...(byMonth.get(month) ?? []), item.amount]);
  }

  const matches: DuplicateMatch[] = [];
  for (const plan of existing) {
    const months = new Set<string>();
    let amount = 0;
    for (const item of plan.installments) {
      const month = monthOf(item.dueDate);
      const same = (byMonth.get(month) ?? []).some(
        (value) => Math.abs(value - item.amount) <= SAME_AMOUNT,
      );
      if (same) {
        months.add(month);
        amount = item.amount;
      }
    }
    if (months.size > 0) {
      matches.push({
        key: plan.key,
        description: plan.description,
        months: [...months].sort(),
        amount,
      });
    }
  }
  return matches;
}

const formatMonth = (month: string) =>
  `${month.slice(5, 7)}/${month.slice(0, 4)}`;

export function duplicatePlanWarning(
  matches: DuplicateMatch[],
): ConfirmationWarning | null {
  if (matches.length === 0) return null;
  const first = matches[0];
  const range =
    first.months.length > 1
      ? `${formatMonth(first.months[0])} a ${formatMonth(first.months[first.months.length - 1])}`
      : formatMonth(first.months[0]);
  const amount = first.amount.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const others =
    matches.length > 1 ? ` (e mais ${matches.length - 1} parcelamento(s))` : "";
  return {
    code: "DUPLICATE_PLAN",
    message: `Este cliente já tem um parcelamento com parcelas de ${amount} nos mesmos meses (${range}) — "${first.description}"${others}. Confirme se não é duplicado.`,
    details: { matches },
  };
}
