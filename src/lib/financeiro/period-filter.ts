/**
 * Estado e cálculo do período do painel financeiro — funções puras, seguras
 * no servidor e no navegador.
 *
 * Moram aqui, e não em `components/painel/PeriodFilter.tsx`, porque aquele
 * arquivo é `"use client"`: tudo o que ele exporta vira, no servidor, uma
 * referência de cliente — chamar `defaultPeriodFilters()` de um Server
 * Component (ex.: `financeListHref` na página do lançamento) derrubava a
 * página com "Attempted to call defaultPeriodFilters() from the server".
 */

import { formatDateBR } from "@/lib/datas";

export const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export type PeriodKind = "month" | "quarter" | "year" | "custom";

export interface PeriodFilterState {
  kind: PeriodKind;
  year: number;
  /** 1-12 */
  month: number;
  /** 1-4 */
  quarter: number;
  /** YYYY-MM-DD (só em "custom"). */
  from: string;
  to: string;
}

export function defaultPeriodFilters(now = new Date()): PeriodFilterState {
  return {
    kind: "month",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    quarter: Math.floor(now.getMonth() / 3) + 1,
    from: "",
    to: "",
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Último dia do mês (1-12) — sem depender de fuso: Date.UTC com dia 0 do
 * mês seguinte devolve o último dia do mês pedido. */
function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Intervalo [from, to] em YYYY-MM-DD, ambos INCLUSIVOS — é o contrato que a
 * API do Financeiro já usava (`saoPauloDateRange`). Período personalizado
 * incompleto devolve o que houver; vazio = carteira inteira.
 */
export function periodRange(state: PeriodFilterState): {
  from: string;
  to: string;
} {
  if (state.kind === "custom") return { from: state.from, to: state.to };
  if (state.kind === "year") {
    return { from: `${state.year}-01-01`, to: `${state.year}-12-31` };
  }
  const firstMonth =
    state.kind === "quarter" ? (state.quarter - 1) * 3 + 1 : state.month;
  const lastMonth = state.kind === "quarter" ? firstMonth + 2 : state.month;
  return {
    from: `${state.year}-${pad(firstMonth)}-01`,
    to: `${state.year}-${pad(lastMonth)}-${pad(lastDayOfMonth(state.year, lastMonth))}`,
  };
}

/** Rótulo curto do período, para os cards dizerem a que mês se referem. */
export function periodLabel(state: PeriodFilterState): string {
  if (state.kind === "custom") {
    if (!state.from && !state.to) return "Todo o período";
    return `${formatDateBR(state.from, "…")} a ${formatDateBR(state.to, "…")}`;
  }
  if (state.kind === "year") return String(state.year);
  if (state.kind === "quarter")
    return `${state.quarter}º trimestre de ${state.year}`;
  return `${MONTHS_PT[state.month - 1]} de ${state.year}`;
}
