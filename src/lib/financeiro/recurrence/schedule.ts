/**
 * Calendário das despesas recorrentes (F2) — funções PURAS, sem banco.
 *
 * Toda data aqui é um DIA CIVIL "YYYY-MM-DD" e toda aritmética de calendário
 * vem de src/lib/datas.ts (nunca `new Date("YYYY-MM-DD")` nem getters locais):
 * o resultado não depende do fuso do servidor.
 *
 * Série: a ocorrência `n` (n >= 0) é calculada SEMPRE a partir da âncora
 * (`startDate`), nunca da ocorrência anterior — mensal a partir de 31/01 dá
 * 31/01, 28/02, 31/03, 30/04 (e não 31 → 28 → 28).
 *
 * - MONTHLY: mês = mês da âncora + n·interval; vencimento = `dueDay`
 *   limitado ao último dia do mês. Período "YYYY-MM".
 * - YEARLY: ano = ano da âncora + n·interval, no MÊS da âncora; vencimento =
 *   `dueDay` limitado ao fim do mês (29/02 vira 28/02 em ano não bissexto e
 *   volta a 29/02 no próximo bissexto). Período "YYYY".
 * - WEEKLY: vencimento = âncora + 7·interval·n dias. Período = semana ISO
 *   "YYYY-Www" (ano-semana ISO, não o ano civil).
 *
 * Início (F3.1): NENHUM vencimento é anterior a `startDate`. Em MONTHLY/YEARLY
 * com `dueDay` menor que o dia do início, o vencimento de n = 0 cairia antes
 * dele (início 25/10, dia 5 → 05/10): esse termo sai da série, que começa no
 * termo seguinte DA SEQUÊNCIA (n = 1: 05/11 no mensal, 05/12 com interval 2 —
 * nenhum período intermediário é inventado). Só n = 0 pode cair antes do
 * início (n >= 1 está num mês posterior). `occurrenceAt` é o termo BRUTO; as
 * enumerações abaixo aplicam o filtro.
 *
 * O período identifica a ocorrência dentro da regra (UNIQUE com
 * recurrenceId): a série nunca tem duas ocorrências no mesmo mês/ano/semana
 * ISO, com qualquer `interval` (o passo mínimo é 1 mês, 1 ano ou 7 dias).
 * Dentro de uma regra todos os períodos têm o mesmo formato, de largura fixa
 * — a ordem de texto é a ordem cronológica.
 */

import {
  addDaysToDateKey,
  addMonthsToDateKey,
  diffDaysBetweenDateKeys,
  endOfMonthDateKey,
  isoWeekKey,
} from "@/lib/datas";
import { RECURRENCE_HORIZON_MONTHS } from "../horizon";

export const RECURRENCE_FREQUENCIES = ["MONTHLY", "WEEKLY", "YEARLY"] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

/** Teto de `interval` por frequência (12 meses, 52 semanas, 10 anos). */
export const MAX_RECURRENCE_INTERVAL: Record<RecurrenceFrequency, number> = {
  MONTHLY: 12,
  WEEKLY: 52,
  YEARLY: 10,
};

/** Horizonte de materialização: até o fim do mês atual + n (M+n, ver
 * `../horizon`), sempre limitado ao `endDate` da regra. É o mesmo horizonte
 * da carteira "a pagar" e do resumo sem período. */
export { RECURRENCE_HORIZON_MONTHS };

export interface RecurrenceSchedule {
  frequency: RecurrenceFrequency;
  interval: number;
  /** Âncora "YYYY-MM-DD". */
  startDate: string;
  /** Último dia coberto "YYYY-MM-DD", ou `null`. */
  endDate: string | null;
  /** Dia do vencimento (1–31) em MONTHLY/YEARLY; `null` em WEEKLY. */
  dueDay: number | null;
}

export interface RecurrenceOccurrence {
  /** recurrencePeriod. */
  period: string;
  /** Vencimento "YYYY-MM-DD". */
  dueDate: string;
}

const pad2 = (value: number) => String(value).padStart(2, "0");

/** Período (recurrencePeriod) que contém o dia civil `dateKey`. */
export function recurrencePeriodOf(
  frequency: RecurrenceFrequency,
  dateKey: string,
): string {
  if (frequency === "WEEKLY") return isoWeekKey(dateKey);
  const monthKey = endOfMonthDateKey(dateKey).slice(0, 7); // valida a data
  return frequency === "MONTHLY" ? monthKey : monthKey.slice(0, 4);
}

/** Dia de vencimento padrão de uma série: o dia da âncora (MONTHLY/YEARLY). */
export function defaultDueDay(
  frequency: RecurrenceFrequency,
  startDate: string,
): number | null {
  return frequency === "WEEKLY" ? null : Number(startDate.slice(8, 10));
}

/** Dia de vencimento gravado na CRIAÇÃO: o informado (MONTHLY/YEARLY) ou,
 * omitido, o dia da âncora. WEEKLY nunca tem. Fonte única — repositório e
 * prévia da tela. */
export function creationDueDay(
  frequency: RecurrenceFrequency,
  startDate: string,
  dueDay?: number | null,
): number | null {
  if (frequency === "WEEKLY") return null;
  return dueDay ?? defaultDueDay(frequency, startDate);
}

/** `dueDay` no mês "YYYY-MM", limitado ao último dia do mês. */
function dueDateInMonth(monthKey: string, dueDay: number): string {
  const lastDay = Number(endOfMonthDateKey(`${monthKey}-01`).slice(8, 10));
  return `${monthKey}-${pad2(Math.min(dueDay, lastDay))}`;
}

function effectiveDueDay(schedule: RecurrenceSchedule): number {
  return (
    schedule.dueDay ?? Number(schedule.startDate.slice(8, 10)) // nunca nulo fora de WEEKLY
  );
}

/**
 * Vencimento de um período MONTHLY ("YYYY-MM") ou YEARLY ("YYYY") com o
 * `dueDay` informado (padrão: o da regra). Usado para recalcular os
 * vencimentos futuros quando o dia de vencimento muda — o período não muda.
 */
export function dueDateForPeriod(
  schedule: RecurrenceSchedule,
  period: string,
  dueDay: number = effectiveDueDay(schedule),
): string {
  if (schedule.frequency === "WEEKLY") {
    throw new RangeError("Recorrência semanal não tem dia de vencimento");
  }
  const monthKey =
    schedule.frequency === "MONTHLY"
      ? period
      : `${period}-${schedule.startDate.slice(5, 7)}`;
  return dueDateInMonth(monthKey, dueDay);
}

/** n-ésima ocorrência da série (n >= 0), calculada a partir da âncora. */
export function occurrenceAt(
  schedule: RecurrenceSchedule,
  n: number,
): RecurrenceOccurrence {
  const { frequency, interval, startDate } = schedule;
  if (frequency === "WEEKLY") {
    const dueDate = addDaysToDateKey(startDate, 7 * interval * n);
    return { period: isoWeekKey(dueDate), dueDate };
  }
  const stepMonths = frequency === "MONTHLY" ? interval : 12 * interval;
  // Soma a partir do dia 1 do mês da âncora (sem clamp) e só depois aplica o
  // dueDay — o fim de um mês curto nunca vira o novo dia-base.
  const monthKey = addMonthsToDateKey(
    `${startDate.slice(0, 7)}-01`,
    stepMonths * n,
  ).slice(0, 7);
  const dueDate = dueDateInMonth(monthKey, effectiveDueDay(schedule));
  return { period: recurrencePeriodOf(frequency, dueDate), dueDate };
}

/** Vencimento válido da série: nunca antes da data de início. */
function startsOnOrAfterStart(
  schedule: RecurrenceSchedule,
  occurrence: RecurrenceOccurrence,
): boolean {
  return occurrence.dueDate >= schedule.startDate;
}

/** O dia de vencimento no período do início já é anterior à data de início
 * (ex.: início 25/10, dia 5): a série começa no próximo termo da sequência. */
export function skipsStartPeriod(schedule: RecurrenceSchedule): boolean {
  return !startsOnOrAfterStart(schedule, occurrenceAt(schedule, 0));
}

/** Índice de uma ocorrência um pouco ANTES de `fromDate` — evita percorrer a
 * série inteira quando a âncora é antiga (o filtro por período acerta o resto). */
function indexNear(schedule: RecurrenceSchedule, fromDate: string): number {
  const { frequency, interval, startDate } = schedule;
  let n: number;
  if (frequency === "WEEKLY") {
    n = Math.floor(
      diffDaysBetweenDateKeys(startDate, fromDate) / (7 * interval),
    );
  } else {
    const monthIndex = (key: string) =>
      Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
    const step = frequency === "MONTHLY" ? interval : 12 * interval;
    n = Math.floor((monthIndex(fromDate) - monthIndex(startDate)) / step);
  }
  return Math.max(0, n - 1);
}

/**
 * Ocorrências a materializar numa janela:
 * - vencimento >= `startDate` (a regra não existia antes do início);
 * - período >= período de `fromDate` (sem retroativo — ver `generateFrom`);
 * - vencimento <= `untilDate` (horizonte M+n) e <= `endDate` da regra.
 */
export function occurrencesInWindow(
  schedule: RecurrenceSchedule,
  window: { fromDate: string; untilDate: string },
): RecurrenceOccurrence[] {
  const fromPeriod = recurrencePeriodOf(schedule.frequency, window.fromDate);
  const limit =
    schedule.endDate && schedule.endDate < window.untilDate
      ? schedule.endDate
      : window.untilDate;
  const result: RecurrenceOccurrence[] = [];
  for (let n = indexNear(schedule, window.fromDate); ; n += 1) {
    const occurrence = occurrenceAt(schedule, n);
    if (occurrence.dueDate > limit) break;
    if (
      startsOnOrAfterStart(schedule, occurrence) &&
      occurrence.period >= fromPeriod
    ) {
      result.push(occurrence);
    }
  }
  return result;
}

/** Último dia do horizonte de materialização: fim do mês de hoje + n.
 * Hoje em setembro/2026 com M+2 → 2026-11-30. */
export function materializationHorizon(
  todayKey: string,
  horizonMonths: number = RECURRENCE_HORIZON_MONTHS,
): string {
  return endOfMonthDateKey(
    addMonthsToDateKey(`${todayKey.slice(0, 7)}-01`, horizonMonths),
  );
}

/**
 * O que uma sincronização materializa HOJE: períodos >= o de `generateFrom`
 * (sem retroativo) até o fim de M+n. Fonte única — usada pelo repositório
 * (criação, reativação, sync) e pela prévia da tela, que por isso mostra
 * exatamente o que será criado.
 */
export function plannedOccurrences(
  schedule: RecurrenceSchedule,
  generateFrom: string,
  todayKey: string,
  horizonMonths: number = RECURRENCE_HORIZON_MONTHS,
): RecurrenceOccurrence[] {
  return occurrencesInWindow(schedule, {
    fromDate: generateFrom,
    untilDate: materializationHorizon(todayKey, horizonMonths),
  });
}

/** As próximas `count` ocorrências com vencimento DEPOIS de `afterDate`
 * (respeita `startDate` e `endDate`) — previsão do que as sincronizações
 * futuras gerarão. */
export function occurrencesAfter(
  schedule: RecurrenceSchedule,
  afterDate: string,
  count: number,
): RecurrenceOccurrence[] {
  const result: RecurrenceOccurrence[] = [];
  if (count <= 0) return result;
  for (let n = indexNear(schedule, afterDate); ; n += 1) {
    const occurrence = occurrenceAt(schedule, n);
    if (schedule.endDate && occurrence.dueDate > schedule.endDate) break;
    if (
      occurrence.dueDate > afterDate &&
      startsOnOrAfterStart(schedule, occurrence)
    ) {
      result.push(occurrence);
      if (result.length === count) break;
    }
  }
  return result;
}

/** Último dia do período que contém `dateKey` (fim do mês, do ano ou o
 * domingo da semana ISO). */
export function endOfPeriod(
  frequency: RecurrenceFrequency,
  dateKey: string,
): string {
  if (frequency === "MONTHLY") return endOfMonthDateKey(dateKey);
  if (frequency === "YEARLY") return `${dateKey.slice(0, 4)}-12-31`;
  const week = isoWeekKey(dateKey);
  for (let days = 6; days > 0; days -= 1) {
    const candidate = addDaysToDateKey(dateKey, days);
    if (isoWeekKey(candidate) === week) return candidate;
  }
  return dateKey;
}

/** Primeiro dia elegível à geração automática (sem retroativo): o maior entre
 * a âncora e hoje. Gravado em `generateFrom` na criação e na reativação. */
export function generationStart(startDate: string, todayKey: string): string {
  return startDate > todayKey ? startDate : todayKey;
}
