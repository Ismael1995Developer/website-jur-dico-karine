/**
 * Guardas de data do Financeiro — funções PURAS (dia civil "YYYY-MM-DD").
 *
 * - Data de pagamento no futuro (depois de hoje em São Paulo): RECUSADA.
 *   Pagamento é fato consumado; o que ainda vai acontecer é vencimento.
 * - Ano fora da faixa razoável: pede CONFIRMAÇÃO (`DATE_RANGE`).
 *   Vencimento: de 01/01/2015 até hoje + 10 anos (cobre 120 parcelas
 *   mensais). Pagamento: a partir de 01/01/2015.
 * - Vencimento anterior ao ano do processo (ano do número CNJ): pede
 *   CONFIRMAÇÃO — costuma ser erro de digitação do ano.
 */

import { addMonthsToDateKey, dateOnlyKey, saoPauloDateKey } from "@/lib/datas";
import type { ConfirmationWarning } from "./confirmations";

export const DATE_MIN_KEY = "2015-01-01";
export const DUE_DATE_MAX_YEARS_AHEAD = 10;

const formatKey = (key: string) =>
  `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;

export function dueDateMaxKey(now: Date = new Date()): string {
  return addMonthsToDateKey(
    saoPauloDateKey(now),
    DUE_DATE_MAX_YEARS_AHEAD * 12,
  );
}

/** Mensagem de recusa para pagamento no futuro, ou `null`. */
export function futurePaymentError(
  paidAt: string | Date | null | undefined,
  now: Date = new Date(),
): string | null {
  const key = dateOnlyKey(paidAt ?? null);
  if (!key) return null;
  const today = saoPauloDateKey(now);
  return key > today
    ? `A data de pagamento (${formatKey(key)}) está no futuro. Registre o pagamento quando ele acontecer — até hoje, ${formatKey(today)}.`
    : null;
}

/** Ano do processo a partir do número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO),
 * com ou sem máscara. `null` quando não é um CNJ reconhecível. */
export function cnjYear(
  processNumber: string | null | undefined,
): number | null {
  if (!processNumber) return null;
  const digits = processNumber.replace(/\D/g, "");
  if (digits.length !== 20) return null;
  const year = Number(digits.slice(9, 13));
  return year >= 1900 && year <= 2100 ? year : null;
}

export interface DateGuardInput {
  dueDate?: string | Date | null;
  paidAt?: string | Date | null;
  processNumber?: string | null;
}

/** Avisos de faixa (precisam de confirmação). Não inclui o pagamento no
 * futuro — esse é recusado por `futurePaymentError`. */
export function dateRangeWarnings(
  input: DateGuardInput,
  now: Date = new Date(),
): ConfirmationWarning[] {
  const warnings: ConfirmationWarning[] = [];
  const due = dateOnlyKey(input.dueDate ?? null);
  const paid = dateOnlyKey(input.paidAt ?? null);
  const maxDue = dueDateMaxKey(now);

  if (due && (due < DATE_MIN_KEY || due > maxDue)) {
    warnings.push({
      code: "DATE_RANGE",
      message: `Vencimento ${formatKey(due)} fora da faixa esperada (${formatKey(DATE_MIN_KEY)} a ${formatKey(maxDue)}). Confira o ano.`,
      details: { field: "dueDate", value: due },
    });
  }
  if (paid && paid < DATE_MIN_KEY) {
    warnings.push({
      code: "DATE_RANGE",
      message: `Data de pagamento ${formatKey(paid)} anterior a ${formatKey(DATE_MIN_KEY)}. Confira o ano.`,
      details: { field: "paidAt", value: paid },
    });
  }
  const processYear = cnjYear(input.processNumber);
  if (due && processYear && Number(due.slice(0, 4)) < processYear) {
    warnings.push({
      code: "DATE_RANGE",
      message: `Vencimento ${formatKey(due)} anterior ao ano do processo (${processYear}). Confira o ano.`,
      details: { field: "dueDate", value: due, processYear },
    });
  }
  return warnings;
}
