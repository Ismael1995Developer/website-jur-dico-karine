import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CircleCheck,
  HandCoins,
  History,
  Minus,
  Receipt,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatDateBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import type { FinanceOverview } from "@/lib/financeiro/overview";
import {
  ACCUMULATED_HINT,
  comparisonLabel,
  expenseChange,
  hasComparison,
  resultChange,
  resultDescription,
  revenueChange,
  type ChangeView,
  type OverviewPeriodKind,
} from "@/lib/financeiro/overview-presentation";
import { portfolioListHref } from "@/lib/financeiro/page-state";
import { MetricCard } from "./parts";

/** Variação contra o período anterior. `tone`: "trend" (receita/resultado:
 * subir é bom) ou "neutral" (despesa: só informa). Ícone + texto sempre —
 * a cor nunca é o único sinal. */
function ChangeLine({
  view,
  tone,
}: {
  view: ChangeView;
  tone: "trend" | "neutral";
}) {
  const Icon =
    view.direction === "flat"
      ? Minus
      : tone === "neutral"
        ? view.direction === "up"
          ? ArrowUpRight
          : ArrowDownRight
        : view.direction === "up"
          ? TrendingUp
          : TrendingDown;
  const color =
    tone === "neutral" || view.direction === "flat"
      ? "text-gray-600"
      : view.direction === "up"
        ? "text-emerald-700"
        : "text-rose-700";
  return (
    <p className={`flex items-center gap-1 ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="font-medium">{view.text}</span>
    </p>
  );
}

/** Resultado previsto do período: o que VENCE no período (pago ou não) a
 * receber menos a pagar — o par do resultado realizado (caixa). */
export function forecastResult(overview: FinanceOverview): number {
  return (
    Math.round((overview.forecast.revenue - overview.forecast.expenses) * 100) /
    100
  );
}

/** Os 4 indicadores principais (realizado × previsto). Sinal sempre em
 * texto + ícone — a cor nunca é o único sinal (WCAG 1.4.1). */
export function OverviewCards({
  overview,
  periodKind,
}: {
  overview: FinanceOverview;
  periodKind: OverviewPeriodKind;
}) {
  const { realized, previousPeriod, forecast } = overview;
  const label = comparisonLabel(periodKind);
  const negative = realized.result < 0;
  const expected = forecastResult(overview);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        label="Receitas realizadas"
        icon={HandCoins}
        value={formatBRL(realized.revenue)}
        valueClassName="text-emerald-700"
      >
        <p className="text-gray-600">
          Líquido do escritório recebido no período (data de pagamento)
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-2 text-gray-600">
          <dt>Bruto recebido</dt>
          <dd className="text-right tabular-nums">
            {formatBRL(realized.grossRevenue)}
          </dd>
          <dt>Parte dos parceiros</dt>
          <dd className="text-right tabular-nums">
            − {formatBRL(realized.partnerShare)}
          </dd>
        </dl>
        {previousPeriod &&
          hasComparison(realized.revenue, previousPeriod.revenue) && (
            <ChangeLine
              tone="trend"
              view={revenueChange(previousPeriod.changes.revenue, label)}
            />
          )}
      </MetricCard>

      <MetricCard
        label="Despesas realizadas"
        icon={Receipt}
        value={formatBRL(realized.expenses)}
      >
        <p className="text-gray-600">Pago no período (data de pagamento)</p>
        {previousPeriod &&
          hasComparison(realized.expenses, previousPeriod.expenses) && (
            <ChangeLine
              tone="neutral"
              view={expenseChange(previousPeriod.changes.expenses, label)}
            />
          )}
      </MetricCard>

      <MetricCard
        label={
          periodKind === "month"
            ? "Resultado do mês (caixa)"
            : "Resultado do período (caixa)"
        }
        icon={Scale}
        value={formatBRL(realized.result)}
        valueClassName={negative ? "text-rose-700" : "text-gray-900"}
      >
        <p className={negative ? "text-rose-700" : "text-gray-600"}>
          {resultDescription(realized.result)}
        </p>
        {previousPeriod &&
          hasComparison(realized.result, previousPeriod.result) && (
            <ChangeLine
              tone="trend"
              view={resultChange(previousPeriod.changes.result, label)}
            />
          )}
      </MetricCard>

      <MetricCard
        label="Resultado previsto"
        icon={CalendarClock}
        value={formatBRL(expected)}
        valueClassName={expected < 0 ? "text-rose-700" : "text-gray-900"}
      >
        <p className="text-gray-600">
          Pelo vencimento: tudo que vence no período, pago ou não
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-2 text-gray-600">
          <dt>A receber (líquido)</dt>
          <dd className="text-right tabular-nums">
            {formatBRL(forecast.revenue)}
          </dd>
          <dt>A pagar</dt>
          <dd className="text-right tabular-nums">
            − {formatBRL(forecast.expenses)}
          </dd>
        </dl>
      </MetricCard>
    </div>
  );
}

/** "Como chegamos a este número" — a composição do resultado, aberta só
 * sob demanda (divulgação progressiva). Mesmos valores dos cards. */
export function ResultComposition({ overview }: { overview: FinanceOverview }) {
  const { realized, forecast } = overview;
  const row = "flex items-baseline justify-between gap-3 py-1";
  return (
    <details className="group rounded-xl border border-gray-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 text-sm font-semibold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
        Como o resultado é calculado
        <span className="text-xs font-normal text-gray-600 group-open:hidden">
          Mostrar composição
        </span>
        <span className="hidden text-xs font-normal text-gray-600 group-open:inline">
          Ocultar
        </span>
      </summary>
      <div className="grid gap-6 border-t border-gray-100 p-4 text-sm md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-600">
            Realizado (data de pagamento)
          </h3>
          <dl className="divide-y divide-gray-100 tabular-nums">
            <div className={row}>
              <dt className="text-gray-700">Honorários recebidos (bruto)</dt>
              <dd>{formatBRL(realized.grossRevenue)}</dd>
            </div>
            <div className={row}>
              <dt className="text-gray-700">(−) Parte dos parceiros</dt>
              <dd>{formatBRL(realized.partnerShare)}</dd>
            </div>
            <div className={`${row} font-semibold`}>
              <dt>(=) Receita líquida do escritório</dt>
              <dd>{formatBRL(realized.revenue)}</dd>
            </div>
            <div className={row}>
              <dt className="text-gray-700">(−) Despesas pagas</dt>
              <dd>{formatBRL(realized.expenses)}</dd>
            </div>
            <div className={`${row} font-semibold`}>
              <dt>(=) Resultado (caixa)</dt>
              <dd>{formatBRL(realized.result)}</dd>
            </div>
          </dl>
        </div>
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-600">
            Previsto (data de vencimento)
          </h3>
          <dl className="divide-y divide-gray-100 tabular-nums">
            <div className={row}>
              <dt className="text-gray-700">A receber no período (líquido)</dt>
              <dd>{formatBRL(forecast.revenue)}</dd>
            </div>
            <div className={row}>
              <dt className="text-gray-700">(−) A pagar no período</dt>
              <dd>{formatBRL(forecast.expenses)}</dd>
            </div>
            <div className={`${row} font-semibold`}>
              <dt>(=) Resultado previsto</dt>
              <dd>{formatBRL(forecastResult(overview))}</dd>
            </div>
          </dl>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-gray-600 md:col-span-2">
          <li>
            A parte do cliente nas parcelas de acordo nunca é receita do
            escritório.
          </li>
          <li>
            O repasse a parceiro com participação percentual já sai da receita —
            por isso não é somado de novo nas despesas. Participação fixa entra
            como despesa.
          </li>
          <li>
            Pagamento parcial conta só o que foi pago; o saldo segue em aberto.
          </li>
          <li>Lançamentos cancelados não entram. Não é saldo bancário.</li>
        </ul>
      </div>
    </details>
  );
}

function OverdueLine({ amount }: { amount: number }) {
  if (amount <= 0) {
    return (
      <p className="flex items-center gap-1 text-gray-500">
        <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Nada vencido
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1 text-amber-800">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="font-medium">{formatBRL(amount)} vencidos</span>
    </p>
  );
}

/** Carteira aberta HOJE (não recortada pelo período — a data é explícita),
 * com acesso direto aos lançamentos que compõem cada número. */
export function PortfolioCards({ overview }: { overview: FinanceOverview }) {
  const { portfolio, accumulated } = overview;
  const asOf = `Posição de hoje, ${formatDateBR(portfolio.asOf)}`;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard
        label="A receber"
        icon={Wallet}
        value={formatBRL(portfolio.receivable)}
        valueClassName="text-gray-900"
        action={
          portfolio.overdueReceivable > 0
            ? {
                href: portfolioListHref("receita", "vencido"),
                label: "Ver recebimentos vencidos",
              }
            : {
                href: portfolioListHref("receita", "aberto"),
                label: "Ver contas a receber",
              }
        }
      >
        <OverdueLine amount={portfolio.overdueReceivable} />
        <p className="text-gray-600">{asOf}</p>
      </MetricCard>
      <MetricCard
        label="A pagar"
        icon={Receipt}
        value={formatBRL(portfolio.payable)}
        valueClassName="text-gray-900"
        action={
          portfolio.overduePayable > 0
            ? {
                href: portfolioListHref("despesa", "vencido"),
                label: "Ver despesas vencidas",
              }
            : {
                href: portfolioListHref("despesa", "aberto"),
                label: "Ver contas a pagar",
              }
        }
      >
        <OverdueLine amount={portfolio.overduePayable} />
        <p className="text-gray-600">
          {asOf} · inclui recorrências já lançadas
        </p>
      </MetricCard>
      <MetricCard
        label="Resultado acumulado registrado"
        icon={History}
        value={formatBRL(accumulated.registeredResult)}
        valueClassName={
          accumulated.registeredResult < 0 ? "text-rose-700" : "text-gray-900"
        }
      >
        <p className="text-gray-600">
          Até {formatDateBR(accumulated.asOf)}. {ACCUMULATED_HINT}
          {accumulated.openingBalance != null
            ? ` Inclui saldo inicial de ${formatBRL(accumulated.openingBalance)}.`
            : ""}
        </p>
      </MetricCard>
    </div>
  );
}
