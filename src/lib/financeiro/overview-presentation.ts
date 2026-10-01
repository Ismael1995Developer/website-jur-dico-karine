/**
 * Visão Geral do Financeiro (F4B) — textos de tela, PUROS. Os números vêm
 * prontos da API (F4A); aqui só se decide COMO dizê-los. Nenhuma fórmula
 * financeira é recalculada.
 */

import { formatBRL } from "./labels";
import type { Change, CashFlowPoint } from "./overview";

/** Mesmos tipos de período do PeriodFilter. */
export type OverviewPeriodKind = "month" | "quarter" | "year" | "custom";

export function comparisonLabel(kind: OverviewPeriodKind): string {
  if (kind === "month") return "mês anterior";
  if (kind === "quarter") return "trimestre anterior";
  if (kind === "year") return "ano anterior";
  return "período anterior";
}

const percentFormat = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "+12,4%" / "−3,0%" / "0,0%" (sinal explícito, vírgula decimal). */
export function formatSignedPercent(value: number): string {
  const text = percentFormat.format(Math.abs(value));
  if (value > 0) return `+${text}%`;
  if (value < 0) return `−${text}%`;
  return `${text}%`;
}

/** "39,4%" — participação de uma categoria (sem sinal). */
export function formatShare(value: number): string {
  return `${percentFormat.format(value)}%`;
}

/** "+R$ 50,00" / "−R$ 50,00". */
export function formatSignedBRL(value: number): string {
  if (value > 0) return `+${formatBRL(value)}`;
  if (value < 0) return `−${formatBRL(Math.abs(value))}`;
  return formatBRL(0);
}

export type ChangeDirection = "up" | "down" | "flat";

export interface ChangeView {
  direction: ChangeDirection;
  text: string;
}

const directionOf = (change: Change): ChangeDirection =>
  change.absolute > 0 ? "up" : change.absolute < 0 ? "down" : "flat";

/** Variação em % quando há base; sem base (anterior = 0), a diferença em R$
 * — nunca um 0% inventado. */
function changeAmount(change: Change): string {
  return change.percent === null
    ? formatSignedBRL(change.absolute)
    : formatSignedPercent(change.percent);
}

/** Receitas: crescimento/queda ("+12,4% vs. mês anterior"). */
export function revenueChange(change: Change, label: string): ChangeView {
  const direction = directionOf(change);
  return {
    direction,
    text:
      direction === "flat"
        ? `Igual ao ${label}`
        : `${changeAmount(change)} vs. ${label}`,
  };
}

/** Despesas: texto NEUTRO — gastar mais não é "melhor" só porque subiu. */
export function expenseChange(change: Change, label: string): ChangeView {
  const direction = directionOf(change);
  return {
    direction,
    text:
      direction === "flat"
        ? `Igual ao ${label}`
        : `${changeAmount(change)} em relação ao ${label}`,
  };
}

/** Resultado: diferença em R$ em palavras ("R$ 2.810,10 acima do mês
 * anterior") — % de resultado com base negativa confunde. */
export function resultChange(change: Change, label: string): ChangeView {
  const direction = directionOf(change);
  const amount = formatBRL(Math.abs(change.absolute));
  return {
    direction,
    text:
      direction === "up"
        ? `${amount} acima do ${label}`
        : direction === "down"
          ? `${amount} abaixo do ${label}`
          : `Igual ao ${label}`,
  };
}

/** Há o que comparar? Atual e anterior zerados → nada a dizer (omitir, em
 * vez de um "Igual ao mês anterior" vazio). */
export function hasComparison(current: number, previous: number): boolean {
  return current !== 0 || previous !== 0;
}

/** Leitura do resultado em palavras (o sinal nunca depende só da cor). */
export function resultDescription(result: number): string {
  if (result > 0) return "Receitas maiores que as despesas";
  if (result < 0) return "Despesas maiores que as receitas";
  return "Receitas iguais às despesas";
}

export function hasCashFlowMovement(points: CashFlowPoint[]): boolean {
  return points.some((point) => point.revenue !== 0 || point.expenses !== 0);
}

export const ACCUMULATED_HINT =
  "Recebimentos menos pagamentos registrados até o fim do período selecionado. Não representa saldo bancário.";

export const FORECAST_VS_REALIZED_HINT =
  "Previsto considera vencimentos do período. Realizado considera a data de pagamento.";

export const PARTNER_SHARE_NOTICE =
  "A participação apurada utiliza as configurações atuais do vínculo com o parceiro.";

export const EMPTY_PERIOD_MESSAGE =
  "Não há movimentações financeiras neste período.";
