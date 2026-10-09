/**
 * Horizonte ÚNICO das despesas recorrentes, em meses além do atual (M+n):
 * até onde o gerador lança ocorrências, até onde elas entram no "a pagar" e
 * no resumo sem período. Ocorrência já lançada além dele não é apagada nem
 * cancelada — aparece em `periodo.despesasFuturas`.
 *
 * Configurável por `NEXT_PUBLIC_FINANCE_RECURRENCE_HORIZON_MONTHS` (0–12).
 * É `NEXT_PUBLIC_` porque a prévia do formulário roda no navegador e precisa
 * mostrar exatamente o que o servidor vai gerar. Não é segredo.
 */

export const DEFAULT_RECURRENCE_HORIZON_MONTHS = 2;
export const MAX_RECURRENCE_HORIZON_MONTHS = 12;

export function parseRecurrenceHorizon(raw: string | undefined): number {
  if (raw == null || raw.trim() === "")
    return DEFAULT_RECURRENCE_HORIZON_MONTHS;
  const value = Number(raw);
  return Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_RECURRENCE_HORIZON_MONTHS
    ? value
    : DEFAULT_RECURRENCE_HORIZON_MONTHS;
}

export const RECURRENCE_HORIZON_MONTHS = parseRecurrenceHorizon(
  process.env.NEXT_PUBLIC_FINANCE_RECURRENCE_HORIZON_MONTHS,
);
