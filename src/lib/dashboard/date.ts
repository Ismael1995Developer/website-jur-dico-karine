/** Helpers compartilhados de período do painel, sempre em São Paulo. */

import { startOfDateOnlyDay } from "@/lib/datas";

export const DASHBOARD_TIME_ZONE = "America/Sao_Paulo";
const SAO_PAULO_OFFSET = "-03:00";
const DAY_MS = 86_400_000;

export function dateKeyInSaoPaulo(value = new Date()): string {
  // eslint-disable-next-line no-restricted-syntax -- técnico: chave YYYY-MM-DD do dia em São Paulo (períodos do painel), não é data exibida.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DASHBOARD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

export function startOfSaoPauloDate(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00${SAO_PAULO_OFFSET}`);
}

export function startOfToday(now = new Date()): Date {
  return startOfSaoPauloDate(dateKeyInSaoPaulo(now));
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * DAY_MS);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  return dateKeyInSaoPaulo(addDays(startOfSaoPauloDate(dateKey), days));
}

export function isDateKey(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

/**
 * A mesma faixa de dias, para colunas DATE-ONLY (`paidAt`/`dueDate` do
 * Financeiro — ver src/lib/datas.ts). Os períodos do painel nascem em
 * meia-noite de SP (certo para instantes como `createdAt`), mas um dia civil
 * date-only começa à meia-noite UTC: recortar `paidAt` por SP jogava o legado
 * gravado às 00:00Z do dia 1º no mês anterior, e o Dashboard divergia do
 * Financeiro.
 */
export function toDateOnlyRange(range: { gte: Date; lt: Date }): {
  gte: Date;
  lt: Date;
} {
  return {
    gte: startOfDateOnlyDay(dateKeyInSaoPaulo(range.gte)),
    lt: startOfDateOnlyDay(dateKeyInSaoPaulo(range.lt)),
  };
}

/** Intervalo inclusivo na UI e exclusivo no limite final para consultas. */
export function saoPauloDateRange(from?: string, to?: string) {
  return {
    ...(isDateKey(from) ? { gte: startOfSaoPauloDate(from) } : {}),
    ...(isDateKey(to) ? { lt: addDays(startOfSaoPauloDate(to), 1) } : {}),
  };
}

export interface DashboardPeriods {
  todayKey: string;
  todayStart: Date;
  tomorrowStart: Date;
  next7Start: Date;
  next30Start: Date;
  monthStart: Date;
  nextMonthStart: Date;
  monthStartKey: string;
  monthEndKey: string;
  next7EndKey: string;
  next30EndKey: string;
}

export function dashboardPeriods(now = new Date()): DashboardPeriods {
  const todayKey = dateKeyInSaoPaulo(now);
  const todayStart = startOfSaoPauloDate(todayKey);
  const [year, month] = todayKey.split("-").map(Number);
  const monthStartKey = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthKey = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;
  const nextMonthStart = startOfSaoPauloDate(nextMonthKey);

  return {
    todayKey,
    todayStart,
    tomorrowStart: addDays(todayStart, 1),
    next7Start: addDays(todayStart, 7),
    next30Start: addDays(todayStart, 30),
    monthStart: startOfSaoPauloDate(monthStartKey),
    nextMonthStart,
    monthStartKey,
    monthEndKey: dateKeyInSaoPaulo(addDays(nextMonthStart, -1)),
    next7EndKey: addDaysToDateKey(todayKey, 6),
    next30EndKey: addDaysToDateKey(todayKey, 29),
  };
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}
