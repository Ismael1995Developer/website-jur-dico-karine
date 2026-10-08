import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CircleCheck,
  Minus,
  TrendingDown,
  TrendingUp,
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

export function OverviewCards({
  overview,
  periodKind,
}: {
  overview: FinanceOverview;
  periodKind: OverviewPeriodKind;
}) {
  const { realized, previousPeriod, accumulated } = overview;
  const label = comparisonLabel(periodKind);
  const negative = realized.result < 0;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        label="Receitas realizadas"
        value={formatBRL(realized.revenue)}
        valueClassName="text-emerald-700"
      >
        <p className="text-gray-500">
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
        value={formatBRL(realized.expenses)}
      >
        <p className="text-gray-500">Pago no período (data de pagamento)</p>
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
        value={formatBRL(realized.result)}
        valueClassName={negative ? "text-rose-700" : "text-gray-900"}
      >
        <p className={negative ? "text-rose-700" : "text-gray-500"}>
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
        label="Resultado acumulado registrado"
        value={formatBRL(accumulated.registeredResult)}
        valueClassName={
          accumulated.registeredResult < 0 ? "text-rose-700" : "text-gray-900"
        }
      >
        <p className="text-gray-500">
          Até {formatDateBR(accumulated.asOf)}. {ACCUMULATED_HINT}
        </p>
      </MetricCard>
    </div>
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

/** Carteira aberta HOJE (não recortada pelo período — a data é explícita). */
export function PortfolioCards({ overview }: { overview: FinanceOverview }) {
  const { portfolio } = overview;
  const asOf = `Posição de hoje, ${formatDateBR(portfolio.asOf)}`;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <MetricCard
        label="A receber"
        value={formatBRL(portfolio.receivable)}
        valueClassName="text-gray-900"
      >
        <OverdueLine amount={portfolio.overdueReceivable} />
        <p className="text-gray-500">{asOf}</p>
      </MetricCard>
      <MetricCard
        label="A pagar"
        value={formatBRL(portfolio.payable)}
        valueClassName="text-gray-900"
      >
        <OverdueLine amount={portfolio.overduePayable} />
        <p className="text-gray-500">
          {asOf} · inclui recorrências já lançadas
        </p>
      </MetricCard>
    </div>
  );
}
