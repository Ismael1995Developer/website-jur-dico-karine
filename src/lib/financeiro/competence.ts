/**
 * Mês de competência do lançamento (item 20) — separado do vencimento e do
 * pagamento. Formato brasileiro na API e na tela: "MM-AAAA" (aceita também
 * "MM/AAAA"). No banco: DATE no dia 1 do mês. Nulo = mês do vencimento.
 *
 * Isomórfico (sem Prisma em runtime): usado pela validação, pelo formulário
 * e pelo repositório.
 */

import type { Prisma } from "@prisma/client";
import {
  addMonthsToDateKey,
  dateOnlyKey,
  dateOnlyRange,
  isValidDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";

const BR_MONTH_RE = /^(\d{2})[-/](\d{4})$/;

export const COMPETENCE_FORMAT_MESSAGE =
  "Competência inválida (use MM-AAAA, ex.: 09-2026)";

/** "MM-AAAA" | "MM/AAAA" → "AAAA-MM-01"; `null` se inválido. */
export function parseCompetenceMonth(value: string): string | null {
  const match = BR_MONTH_RE.exec(value.trim());
  if (!match) return null;
  const key = `${match[2]}-${match[1]}-01`;
  return isValidDateKey(key) && Number(match[2]) >= 2000 ? key : null;
}

/** DATE do banco (ou "AAAA-MM-DD") → "MM-AAAA". */
export function formatCompetenceMonth(
  value: Date | string | null | undefined,
): string | null {
  const key = dateOnlyKey(value ?? null);
  return key ? `${key.slice(5, 7)}-${key.slice(0, 4)}` : null;
}

/** "AAAA-MM-01" → valor gravado na coluna DATE. */
export function competenceMonthValue(monthKey: string): Date {
  return startOfDateOnlyDay(monthKey);
}

/** Competência de uma ocorrência recorrente: mês do vencimento + offset
 * (0 = mesmo mês, -1 = mês anterior). `null` quando o offset é 0 — nesse
 * caso a competência já é o mês do vencimento e o campo fica vazio. */
export function recurrenceCompetence(
  dueDateKey: string,
  offsetMonths: number,
): Date | null {
  if (!offsetMonths) return null;
  return competenceMonthValue(
    addMonthsToDateKey(`${dueDateKey.slice(0, 7)}-01`, offsetMonths),
  );
}

const firstOfMonth = (dateKey: string) => `${dateKey.slice(0, 7)}-01`;

/**
 * Recorte do período por COMPETÊNCIA: a competência informada manda; sem
 * ela, vale o mês do vencimento (o recorte por vencimento de sempre). Mês
 * de competência entra quando está entre o mês de `from` e o mês de `to`.
 * Sem `from`/`to`: `undefined` (sem recorte).
 */
export function competencePeriodWhere(
  from?: string,
  to?: string,
): Prisma.FinancialEntryWhereInput | undefined {
  const validFrom = from && isValidDateKey(from) ? from : undefined;
  const validTo = to && isValidDateKey(to) ? to : undefined;
  if (!validFrom && !validTo) return undefined;
  const competenceMonth = {
    ...(validFrom ? { gte: startOfDateOnlyDay(firstOfMonth(validFrom)) } : {}),
    ...(validTo ? { lte: startOfDateOnlyDay(firstOfMonth(validTo)) } : {}),
  };
  return {
    OR: [
      { competenceMonth },
      { competenceMonth: null, dueDate: dateOnlyRange(validFrom, validTo) },
    ],
  };
}
