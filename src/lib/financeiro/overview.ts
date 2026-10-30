/**
 * Visão Geral do Financeiro (F4A) — contrato, tipos e regras PURAS (sem
 * banco, seguras no navegador). O read model fica em overview-repository.ts.
 *
 * Dois eixos, nunca misturados:
 * - REALIZADO (caixa): `paidAt` no período — o que de fato entrou/saiu;
 * - PREVISTO (vencimento): `dueDate` no período, pago ou não, não cancelado.
 * Um lançamento que vence em 31/08 e é pago em 05/09 é previsto em agosto e
 * realizado em setembro.
 *
 * `dueDate` e `paidAt` são DATE-ONLY neste sistema (src/lib/datas.ts: a baixa
 * grava o dia informado via `parseBrazilDate`, meio-dia de SP; o legado é
 * 00:00Z). Os dois eixos usam a faixa por dia civil (`dateOnlyRange`) e o mês
 * do dia civil (`dateOnlyKey`) — a faixa por meia-noite de SP jogaria o
 * legado 00:00Z do dia 1º no mês anterior.
 *
 * Dinheiro: cada valor por lançamento vem dos helpers autoritativos
 * (office-revenue) e é somado em CENTAVOS inteiros; vira reais (`number`,
 * como os DTOs do Financeiro) só na fronteira JSON — 0,10 + 0,20 = 0,30.
 */

import { z } from "zod";
import {
  addMonthsToDateKey,
  diffDaysBetweenDateKeys,
  endOfMonthDateKey,
  isValidDateKey,
} from "@/lib/datas";
import { CATEGORY_LABELS } from "./labels";

/* --------------------------------- dinheiro -------------------------------- */

/** Centavos inteiros: somas exatas. */
export type Cents = number;

/** Reais (já calculados pelos helpers autoritativos) → centavos. Valores
 * gravados têm 2 casas; só a participação percentual de parceiro pode ter
 * fração de centavo — arredondada por lançamento (meio centavo para cima). */
export function toCents(value: number): Cents {
  return Math.round(value * 100);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

/** Participação percentual com 2 casas; 0 quando o total é 0 (nunca NaN). */
export function percentageOf(part: Cents, total: Cents): number {
  if (total === 0) return 0;
  return Math.round((part / total) * 10_000) / 100;
}

export interface Change {
  /** Diferença em reais (atual - anterior). */
  absolute: number;
  /** Variação % sobre o anterior; `null` quando o anterior é 0 (sem base). */
  percent: number | null;
}

export function changeOf(current: Cents, previous: Cents): Change {
  return {
    absolute: fromCents(current - previous),
    percent:
      previous === 0
        ? null
        : Math.round(((current - previous) / Math.abs(previous)) * 10_000) /
          100,
  };
}

/* --------------------------------- período --------------------------------- */

/** ~10 anos: teto de segurança do intervalo pedido. */
export const MAX_OVERVIEW_DAYS = 3660;
/** Meses da série de fluxo de caixa (terminando no mês de `to`). */
export const CASH_FLOW_MONTHS = 12;

const dateKey = (label: string) =>
  z
    .string({ error: `Informe ${label} (AAAA-MM-DD)` })
    .refine(isValidDateKey, `${label} inválida (use AAAA-MM-DD)`);

/** Mesmo contrato de período do Financeiro (`from`/`to` "YYYY-MM-DD",
 * inclusivos — PeriodFilter.periodRange), aqui obrigatórios. */
export const financeOverviewQuerySchema = z
  .object({ from: dateKey("a data inicial"), to: dateKey("a data final") })
  .superRefine((value, ctx) => {
    // O Zod roda esta etapa mesmo com campo inválido: sem datas válidas, a
    // conta de dias lançaria (500 em vez de 400).
    if (!isValidDateKey(value.from) || !isValidDateKey(value.to)) return;
    if (value.from > value.to) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "A data inicial não pode ser posterior à final",
      });
    } else if (
      diffDaysBetweenDateKeys(value.from, value.to) >= MAX_OVERVIEW_DAYS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "Período longo demais (máximo de 10 anos)",
      });
    }
  });

export type FinanceOverviewQuery = z.infer<typeof financeOverviewQuerySchema>;

/** "YYYY-MM" de um dia civil. */
export function monthOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/** Meses "YYYY-MM" de `fromMonth` a `toMonth`, inclusive, em ordem. */
export function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const months: string[] = [];
  for (
    let day = `${fromMonth}-01`;
    monthOf(day) <= toMonth;
    day = addMonthsToDateKey(day, 1)
  ) {
    months.push(monthOf(day));
  }
  return months;
}

/** Série do fluxo: os 12 meses que terminam no mês de `to`; um período mais
 * longo estende a série até o mês de `from`. */
export function cashFlowMonths(from: string, to: string): string[] {
  const last = monthOf(to);
  const twelveBack = monthOf(
    addMonthsToDateKey(`${last}-01`, -(CASH_FLOW_MONTHS - 1)),
  );
  const first = monthOf(from) < twelveBack ? monthOf(from) : twelveBack;
  return monthsBetween(first, last);
}

/**
 * Período anterior para comparação — só quando o período é formado por MESES
 * CIVIS INTEIROS (começa no dia 1º e termina no último dia de um mês): mês →
 * mês anterior, trimestre → trimestre anterior, ano → ano anterior, e
 * qualquer bloco de N meses inteiros → os N meses imediatamente antes.
 * Intervalo personalizado com dias soltos → `null` (sem comparação: "mesma
 * duração em dias" compararia meses de tamanhos diferentes).
 */
export function previousPeriod(
  from: string,
  to: string,
): { from: string; to: string } | null {
  if (from.slice(8) !== "01" || to !== endOfMonthDateKey(to)) return null;
  const months = monthsBetween(monthOf(from), monthOf(to)).length;
  const previousFrom = addMonthsToDateKey(from, -months);
  return {
    from: previousFrom,
    to: endOfMonthDateKey(addMonthsToDateKey(from, -1)),
  };
}

/* --------------------------------- origem ---------------------------------- */

/** Origem DERIVADA de um lançamento (não é coluna): base do futuro filtro
 * da aba Financeiro. Ordem de precedência = ordem da lista. */
export const ENTRY_ORIGINS = [
  "PARCELA_ACORDO",
  "REPASSE_PARCEIRO",
  "RECORRENTE",
  "AVULSA",
] as const;
export type EntryOrigin = (typeof ENTRY_ORIGINS)[number];

export function entryOrigin(entry: {
  agreementInstallment?: unknown;
  partnerLawyerId: number | null;
  recurrenceId: number | null;
}): EntryOrigin {
  if (entry.agreementInstallment) return "PARCELA_ACORDO";
  if (entry.partnerLawyerId != null) return "REPASSE_PARCEIRO";
  if (entry.recurrenceId != null) return "RECORRENTE";
  return "AVULSA";
}

/* -------------------------------- categorias ------------------------------- */

export const UNCATEGORIZED_LABEL = "Sem categoria";

/** Categoria gravada → chave do agrupamento (`null` = sem categoria: nulo,
 * vazio ou só espaços — legado, nunca alterado no banco). */
export function categoryKey(
  category: string | null | undefined,
): string | null {
  const trimmed = category?.trim();
  return trimmed ? trimmed : null;
}

export function categoryLabel(category: string | null): string {
  if (category === null) return UNCATEGORIZED_LABEL;
  return CATEGORY_LABELS[category] ?? category;
}

export interface CategoryAmount {
  /** Chave técnica gravada; `null` = sem categoria. */
  category: string | null;
  label: string;
  amount: number;
  /** % do total de despesas realizadas do período (2 casas). */
  percentage: number;
}

export interface GroupedCategories {
  top: CategoryAmount[];
  /** Soma das categorias além do limite ("Outras"), ou `null`. */
  others: { amount: number; percentage: number; categories: number } | null;
}

/**
 * Agrupamento do gráfico: as `limit` maiores + "Outras". Fonte ÚNICA da
 * regra (a API devolve a lista completa ordenada; a tela agrupa com esta
 * função), somando em centavos.
 */
export function groupExpenseCategories(
  items: CategoryAmount[],
  limit = 8,
): GroupedCategories {
  if (items.length <= limit) return { top: items, others: null };
  const rest = items.slice(limit);
  const totalCents = items.reduce((sum, item) => sum + toCents(item.amount), 0);
  const restCents = rest.reduce((sum, item) => sum + toCents(item.amount), 0);
  return {
    top: items.slice(0, limit),
    others: {
      amount: fromCents(restCents),
      percentage: percentageOf(restCents, totalCents),
      categories: rest.length,
    },
  };
}

/* ---------------------------------- tipos ---------------------------------- */

export interface FinanceOverviewTotals {
  revenue: number;
  expenses: number;
  /** revenue - expenses. */
  result: number;
}

export interface CashFlowPoint extends FinanceOverviewTotals {
  /** "YYYY-MM" — a formatação MM/AAAA fica na tela. */
  month: string;
}

export interface ForecastRealizedPair {
  /** Eixo `dueDate`. */
  forecast: number;
  /** Eixo `paidAt`. */
  realized: number;
}

export interface PartnerOverviewItem {
  lawyerId: number;
  name: string;
  /** "Apurado": participação PERCENTUAL do parceiro sobre as parcelas de
   * acordo RECEBIDAS no período (eixo `paidAt`) — a mesma dedução da receita
   * do escritório (office-revenue). Participação `fixo` não entra. */
  shareOnRealizedRevenue: number;
  /** "Repassado": repasses (despesa com `partnerLawyerId`) PAGOS no período,
   * de participação percentual ou fixa. */
  payoutsPaid: number;
  /** Repasses lançados e ainda não pagos (carteira, hoje). */
  payoutsOpen: number;
  /** Tem participação `fixo` em algum processo: o "apurado" não a cobre. */
  hasFixedParticipation: boolean;
  /** Soma dos valores fixos CONTRATADOS (total do processo, sem período). */
  fixedAgreedTotal: number;
}

export interface FinanceOverview {
  period: {
    from: string;
    to: string;
    /** Hoje em SP — referência da carteira e do "vencido". */
    today: string;
  };
  /** REALIZADO (caixa), eixo `paidAt`. `result` = resultado do período
   * (caixa) — não é lucro. */
  realized: FinanceOverviewTotals & {
    basis: "paidAt";
    /** Honorários do escritório recebidos, antes dos parceiros. */
    grossRevenue: number;
    /** Parte dos parceiros sobre o recebido (proporcional, se parcial).
     * `revenue` = `grossRevenue - partnerShare` (líquido do escritório). */
    partnerShare: number;
  };
  /** Mesmo cálculo do período anterior equivalente, ou `null` (ver
   * `previousPeriod`). */
  previousPeriod:
    | (FinanceOverviewTotals & {
        from: string;
        to: string;
        changes: { revenue: Change; expenses: Change; result: Change };
      })
    | null;
  /** PREVISTO, eixo `dueDate` (pago ou não, não cancelado). */
  forecast: { basis: "dueDate"; revenue: number; expenses: number };
  forecastVsRealized: {
    revenue: ForecastRealizedPair;
    expenses: ForecastRealizedPair;
    /** Mês a mês dentro do período (gráfico). */
    months: {
      month: string;
      revenue: ForecastRealizedPair;
      expenses: ForecastRealizedPair;
    }[];
  };
  /** Carteira aberta HOJE (não recortada pelo período). */
  portfolio: {
    asOf: string;
    receivable: number;
    overdueReceivable: number;
    payable: number;
    overduePayable: number;
  };
  /** Resultado acumulado REGISTRADO até o fim do período: saldo inicial do
   * tenant (quando a data de corte já chegou) + recebido - pago.
   * Não é saldo de conta: não há conta bancária nem caixinha. */
  accumulated: {
    asOf: string;
    revenue: number;
    expenses: number;
    /** Saldo inicial somado neste acumulado. `null` quando ainda não vale. */
    openingBalance: number | null;
    registeredResult: number;
  };
  /** Realizado (eixo `paidAt`) mês a mês, ordem cronológica, meses sem
   * movimento com zero. */
  cashFlow: CashFlowPoint[];
  /** Despesas REALIZADAS do período por categoria, maior primeiro. Agrupar
   * para o gráfico com `groupExpenseCategories`. */
  expensesByCategory: CategoryAmount[];
  /** As mesmas despesas realizadas, por origem derivada. */
  expensesByOrigin: { origin: EntryOrigin; amount: number }[];
  partners: {
    items: PartnerOverviewItem[];
    /** "A repassar" NÃO é calculado — ver `PARTNER_OUTSTANDING_UNAVAILABLE`. */
    outstanding: { available: false; reasons: string[] };
  };
}

/**
 * Por que "a repassar" (apurado - repassado) não é devolvido: os dois números
 * não são comparáveis com segurança no modelo atual.
 */
export const PARTNER_OUTSTANDING_UNAVAILABLE: string[] = [
  "Repasse não é vinculado à parcela/período que o originou: um repasse pago neste período pode se referir a participação apurada em outro.",
  "Participação fixa gera repasse sem 'apurado' correspondente (não é rateada por parcela).",
  "Receita manual vinculada a processo com parceiro não tem participação apurada (só parcela de acordo tem).",
  "O percentual do parceiro não é guardado por parcela: alterá-lo muda o apurado histórico.",
];
