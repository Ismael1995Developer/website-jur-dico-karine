import { formatMonthYearBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import type {
  FinanceOverview,
  ForecastRealizedPair,
} from "@/lib/financeiro/overview";
import {
  EMPTY_PERIOD_MESSAGE,
  FORECAST_VS_REALIZED_HINT,
} from "@/lib/financeiro/overview-presentation";
import { EmptyState, SectionCard, SERIES_COLORS, Swatch } from "./parts";

function PairBars({
  title,
  pair,
  max,
}: {
  title: string;
  pair: ForecastRealizedPair;
  max: number;
}) {
  const rows = [
    {
      label: "Previsto",
      value: pair.forecast,
      color: SERIES_COLORS.forecast,
    },
    {
      label: "Realizado",
      value: pair.realized,
      color: SERIES_COLORS.realized,
    },
  ];
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-600">
        {title}
      </h4>
      <dl className="mt-1.5 space-y-2">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <dt className="flex items-center gap-1.5 text-gray-700">
                <Swatch color={row.color} />
                {row.label}
              </dt>
              <dd className="tabular-nums text-gray-900">
                {formatBRL(row.value)}
              </dd>
            </div>
            <div className="mt-1 h-2 rounded-full bg-gray-100" aria-hidden>
              <div
                className="h-2 rounded-full"
                style={{
                  width: max > 0 ? `${(row.value / max) * 100}%` : "0%",
                  backgroundColor: row.color,
                }}
              />
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Previsto (vencimento) × realizado (pagamento) do período — os dois eixos
 * da F4A, lado a lado, sem misturar. */
export default function ForecastVsRealized({
  overview,
}: {
  overview: FinanceOverview;
}) {
  const { revenue, expenses, months } = overview.forecastVsRealized;
  const max = Math.max(
    revenue.forecast,
    revenue.realized,
    expenses.forecast,
    expenses.realized,
  );
  return (
    <SectionCard
      titleId="previsto-realizado-titulo"
      title="Previsto x realizado"
      subtitle={FORECAST_VS_REALIZED_HINT}
    >
      {max === 0 ? (
        <EmptyState>{EMPTY_PERIOD_MESSAGE}</EmptyState>
      ) : (
        <div className="space-y-4">
          <PairBars title="Receitas" pair={revenue} max={max} />
          <PairBars title="Despesas" pair={expenses} max={max} />
        </div>
      )}

      {months.length > 1 && max > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
            Ver mês a mês
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <caption className="sr-only">
                Previsto e realizado por mês
              </caption>
              <thead className="text-left text-gray-500">
                <tr>
                  <th scope="col" className="py-1 pr-2 font-medium">
                    Mês
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    Receitas previstas
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    Receitas realizadas
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    Despesas previstas
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right font-medium">
                    Despesas realizadas
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 tabular-nums text-gray-800">
                {months.map((month) => (
                  <tr key={month.month}>
                    <th scope="row" className="py-1 pr-2 text-left font-normal">
                      {formatMonthYearBR(month.month)}
                    </th>
                    <td className="py-1 pl-2 text-right">
                      {formatBRL(month.revenue.forecast)}
                    </td>
                    <td className="py-1 pl-2 text-right">
                      {formatBRL(month.revenue.realized)}
                    </td>
                    <td className="py-1 pl-2 text-right">
                      {formatBRL(month.expenses.forecast)}
                    </td>
                    <td className="py-1 pl-2 text-right">
                      {formatBRL(month.expenses.realized)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </SectionCard>
  );
}
