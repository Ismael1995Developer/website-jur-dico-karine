/**
 * Estado da página do Financeiro NA URL (auditoria do Financeiro, 07.01) —
 * funções puras, seguras no navegador.
 *
 * Antes o período e os filtros viviam só em `useState`: abrir um lançamento
 * e voltar, ou recarregar a página, voltava tudo para o mês atual. Agora
 * aba, período, filtros e página são parâmetros de URL — o "voltar" do
 * navegador, um link copiado e o botão "Voltar" do detalhe reabrem a tela
 * exatamente como estava.
 *
 * Formato (curto e legível):
 *   ?aba=lancamentos&periodo=2026-10&type=receita&status=vencido&q=…&pagina=2
 *   periodo: "2026-10" (mês) · "2026-T4" (trimestre) · "2026" (ano) ·
 *   "tudo" (sem recorte — carteira inteira, ex.: todos os vencidos)
 *   personalizado: ?de=2026-10-01&ate=2026-10-15
 * Compatível com os links antigos (`?type=…&status=…`, `?from=…&to=…`).
 */

import { isValidDateKey } from "@/lib/datas";
import {
  defaultPeriodFilters,
  type PeriodFilterState,
} from "@/components/painel/PeriodFilter";

export const FINANCE_TABS = [
  "visao-geral",
  "lancamentos",
  "rentabilidade",
  "competencia",
] as const;
export type FinanceTab = (typeof FINANCE_TABS)[number];

export const FINANCE_TAB_LABELS: Record<FinanceTab, string> = {
  "visao-geral": "Visão geral",
  lancamentos: "Lançamentos",
  rentabilidade: "Rentabilidade",
  competencia: "Por competência",
};

const ENTRY_TYPES = ["receita", "despesa"] as const;
const ENTRY_STATUSES = [
  "pendente",
  "vencido",
  "pago",
  "parcial",
  "cancelado",
  "aberto",
] as const;

export interface FinancePageState {
  tab: FinanceTab;
  period: PeriodFilterState;
  type: "" | (typeof ENTRY_TYPES)[number];
  status: "" | (typeof ENTRY_STATUSES)[number];
  q: string;
  page: number;
}

const oneOf = <T extends string>(
  list: readonly T[],
  value: string | null,
): T | null =>
  value !== null && (list as readonly string[]).includes(value)
    ? (value as T)
    : null;

/** Período da URL; inválido ou ausente = padrão (mês atual). */
function parsePeriod(params: URLSearchParams, now: Date): PeriodFilterState {
  const base = defaultPeriodFilters(now);
  const from = params.get("de") ?? params.get("from") ?? "";
  const to = params.get("ate") ?? params.get("to") ?? "";
  if (from || to) {
    return {
      ...base,
      kind: "custom",
      from: isValidDateKey(from) ? from : "",
      to: isValidDateKey(to) ? to : "",
    };
  }
  const periodo = params.get("periodo") ?? "";
  if (periodo === "tudo") return { ...base, kind: "custom", from: "", to: "" };
  let match = /^(\d{4})-(\d{2})$/.exec(periodo);
  if (match) {
    const month = Number(match[2]);
    if (month >= 1 && month <= 12)
      return { ...base, kind: "month", year: Number(match[1]), month };
  }
  match = /^(\d{4})-T([1-4])$/.exec(periodo);
  if (match)
    return {
      ...base,
      kind: "quarter",
      year: Number(match[1]),
      quarter: Number(match[2]),
    };
  match = /^(\d{4})$/.exec(periodo);
  if (match) return { ...base, kind: "year", year: Number(match[1]) };
  return base;
}

export function parseFinancePageState(
  search: string | URLSearchParams,
  now: Date = new Date(),
): FinancePageState {
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const type = oneOf(ENTRY_TYPES, params.get("type")) ?? "";
  const status = oneOf(ENTRY_STATUSES, params.get("status")) ?? "";
  const page = Number(params.get("pagina") ?? "1");
  // Link antigo com filtro de lista (ex.: card do Dashboard) abre a lista.
  const tab =
    oneOf(FINANCE_TABS, params.get("aba")) ??
    (type || status ? "lancamentos" : "visao-geral");
  return {
    tab,
    period: parsePeriod(params, now),
    type,
    status,
    q: (params.get("q") ?? "").slice(0, 200),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Query canônica (sem "?"). Omite o que é padrão para a URL ficar curta;
 * o período vai sempre — um link copiado não muda de mês com o tempo. */
export function serializeFinancePageState(state: FinancePageState): string {
  const params = new URLSearchParams();
  if (state.tab !== "visao-geral") params.set("aba", state.tab);
  const { period } = state;
  if (period.kind === "custom") {
    if (!period.from && !period.to) params.set("periodo", "tudo");
    if (period.from) params.set("de", period.from);
    if (period.to) params.set("ate", period.to);
  } else if (period.kind === "year") {
    params.set("periodo", String(period.year));
  } else if (period.kind === "quarter") {
    params.set("periodo", `${period.year}-T${period.quarter}`);
  } else {
    params.set("periodo", `${period.year}-${pad(period.month)}`);
  }
  if (state.type) params.set("type", state.type);
  if (state.status) params.set("status", state.status);
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.page > 1) params.set("pagina", String(state.page));
  return params.toString();
}

export const FINANCE_LIST_PATH = "/painel/financeiro";

/** Endereço da página do Financeiro a partir de uma query recebida de fora
 * (`?voltar=` do detalhe). Nunca devolve outro destino: a query é relida e
 * reescrita só com as chaves conhecidas — não há redirecionamento aberto. */
export function financeListHref(query?: string | null): string {
  if (!query) return FINANCE_LIST_PATH;
  const canonical = serializeFinancePageState(parseFinancePageState(query));
  return canonical ? `${FINANCE_LIST_PATH}?${canonical}` : FINANCE_LIST_PATH;
}

/** Link para o detalhe de um lançamento levando o estado atual da lista. */
export function entryDetailHref(entryId: number, listQuery: string): string {
  return listQuery
    ? `${FINANCE_LIST_PATH}/${entryId}?voltar=${encodeURIComponent(listQuery)}`
    : `${FINANCE_LIST_PATH}/${entryId}`;
}

/** Lista de lançamentos já filtrada, sem recorte de período — destino dos
 * indicadores de carteira ("vencidos hoje" não dependem do mês escolhido). */
export function portfolioListHref(
  type: "receita" | "despesa",
  status: "aberto" | "vencido",
): string {
  return `${FINANCE_LIST_PATH}?${serializeFinancePageState({
    tab: "lancamentos",
    period: { ...defaultPeriodFilters(), kind: "custom", from: "", to: "" },
    type,
    status,
    q: "",
    page: 1,
  })}`;
}
