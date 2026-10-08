/**
 * Prévia das despesas recorrentes (F3) — funções PURAS e seguras no
 * navegador (só dependem de schedule.ts → src/lib/datas.ts).
 *
 * Não há algoritmo de calendário aqui: tudo vem de schedule.ts, a mesma fonte
 * que o repositório usa para materializar. `createdNow` é exatamente o que
 * `createFinancialRecurrence` cria (mesma `plannedOccurrences` com o mesmo
 * `generateFrom`); `later` é a previsão das sincronizações seguintes.
 */

import { addDaysToDateKey } from "@/lib/datas";
import {
  creationDueDay,
  generationStart,
  materializationHorizon,
  occurrencesAfter,
  plannedOccurrences,
  recurrencePeriodOf,
  RECURRENCE_HORIZON_MONTHS,
  skipsStartPeriod,
  type RecurrenceFrequency,
  type RecurrenceOccurrence,
  type RecurrenceSchedule,
} from "./schedule";

/** Mínimo de vencimentos que a prévia mostra (criados agora + previstos). */
export const PREVIEW_MINIMUM = 3;

export interface RecurrencePreviewInput {
  frequency: RecurrenceFrequency;
  interval: number;
  /** "YYYY-MM-DD". */
  startDate: string;
  endDate?: string | null;
  /** Dia do vencimento escolhido (MONTHLY/YEARLY); omitido = dia do início. */
  dueDay?: number | null;
}

export interface RecurrencePreview {
  schedule: RecurrenceSchedule;
  /** Primeiro dia elegível (sem retroativo): max(início, hoje). */
  generateFrom: string;
  /** Último dia que a criação deixa lançado (fim do mês de hoje + 2). */
  horizon: string;
  /** Lançamentos que a criação gera AGORA — idênticos aos do backend. */
  createdNow: RecurrenceOccurrence[];
  /** Próximos vencimentos previstos depois do horizonte (gerados ao
   * sincronizar), só para completar o mínimo da prévia. */
  later: RecurrenceOccurrence[];
  /** Dos criados agora, os que já nascem vencidos (vencimento < hoje). */
  overdue: RecurrenceOccurrence[];
  /** O início cai num período ANTERIOR ao atual: esses períodos não são
   * lançados (sem retroativo). */
  skipsPastPeriods: boolean;
  /** O dia de vencimento no período do início já é anterior à data de
   * início: o primeiro lançamento fica no próximo período da sequência. */
  startsNextPeriod: boolean;
}

/** Agenda que a CRIAÇÃO grava — mesmo `creationDueDay` do repositório. */
export function creationSchedule(
  input: RecurrencePreviewInput,
): RecurrenceSchedule {
  return {
    frequency: input.frequency,
    interval: input.interval,
    startDate: input.startDate,
    endDate: input.endDate || null,
    dueDay: creationDueDay(input.frequency, input.startDate, input.dueDay),
  };
}

/** Prévia da criação de uma regra "hoje" (`todayKey`, dia civil de SP). */
export function previewRecurrenceCreation(
  input: RecurrencePreviewInput,
  todayKey: string,
  minimum: number = PREVIEW_MINIMUM,
  horizonMonths: number = RECURRENCE_HORIZON_MONTHS,
): RecurrencePreview {
  const schedule = creationSchedule(input);
  const generateFrom = generationStart(input.startDate, todayKey);
  const horizon = materializationHorizon(todayKey, horizonMonths);
  const createdNow = plannedOccurrences(
    schedule,
    generateFrom,
    todayKey,
    horizonMonths,
  );
  const skipsPastPeriods =
    recurrencePeriodOf(input.frequency, input.startDate) <
    recurrencePeriodOf(input.frequency, generateFrom);
  const later = occurrencesAfter(
    schedule,
    horizon,
    Math.max(0, minimum - createdNow.length),
  );
  return {
    schedule,
    generateFrom,
    horizon,
    createdNow,
    later,
    overdue: createdNow.filter((occurrence) => occurrence.dueDate < todayKey),
    skipsPastPeriods,
    // Início antigo: o período dele já ficou para trás de qualquer forma.
    startsNextPeriod: !skipsPastPeriods && skipsStartPeriod(schedule),
  };
}

/** Agenda de uma regra salva (DTO da API). */
export function scheduleFromRecurrence(recurrence: {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  dueDay: number | null;
}): RecurrenceSchedule {
  return {
    frequency: recurrence.frequency,
    interval: recurrence.interval,
    startDate: recurrence.startDate,
    endDate: recurrence.endDate,
    dueDay: recurrence.dueDay,
  };
}

/**
 * "Próximo vencimento" da lista: o lançamento em aberto mais antigo, se
 * houver (pode estar vencido); senão, numa regra ATIVA, a próxima data
 * prevista pela agenda. Pausada/encerrada sem lançamento em aberto: nada.
 */
export function nextDueForList(
  recurrence: {
    status: string;
    nextDueDate: string | null;
    frequency: RecurrenceFrequency;
    interval: number;
    startDate: string;
    endDate: string | null;
    dueDay: number | null;
  },
  todayKey: string,
): { date: string; kind: "aberto" | "previsto"; overdue: boolean } | null {
  if (recurrence.nextDueDate) {
    return {
      date: recurrence.nextDueDate,
      kind: "aberto",
      overdue: recurrence.nextDueDate < todayKey,
    };
  }
  if (recurrence.status !== "ATIVA") return null;
  const forecast = nextForecastDueDate(
    scheduleFromRecurrence(recurrence),
    todayKey,
  );
  return forecast ? { date: forecast, kind: "previsto", overdue: false } : null;
}

/** Próximo vencimento PREVISTO de uma regra (dia >= hoje), para a lista
 * quando ainda não há lançamento em aberto materializado. */
export function nextForecastDueDate(
  schedule: RecurrenceSchedule,
  todayKey: string,
): string | null {
  // `occurrencesAfter` é estrito: a partir de ontem inclui o vencimento de hoje.
  const [next] = occurrencesAfter(schedule, addDaysToDateKey(todayKey, -1), 1);
  return next?.dueDate ?? null;
}
