"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMonthYearBR } from "@/lib/datas";
import { formatBRL } from "@/lib/financeiro/labels";
import type { CashFlowPoint } from "@/lib/financeiro/overview";
import { hasCashFlowMovement } from "@/lib/financeiro/overview-presentation";
import { EmptyState, SectionCard, SERIES_COLORS, Swatch } from "./parts";

const compactBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const SERIES = [
  { key: "Receitas", color: SERIES_COLORS.revenue },
  { key: "Despesas", color: SERIES_COLORS.expenses },
  { key: "Resultado", color: SERIES_COLORS.result },
] as const;

/** Tooltip: valor completo em R$; texto em cor de texto, a cor da série só no
 * quadradinho ao lado (dataviz: texto nunca veste a cor da série). */
function TooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value: number; name: string; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-md">
      <p className="mb-1 font-semibold text-gray-900">{label}</p>
      {payload.map((item) => (
        <p key={item.name} className="flex items-center gap-2 text-gray-700">
          <Swatch color={item.color} />
          {item.name}:{" "}
          <span className="text-gray-900">{formatBRL(item.value)}</span>
        </p>
      ))}
    </div>
  );
}

/**
 * Fluxo de caixa: realizado (data de pagamento) mês a mês, janela que a API
 * devolve terminando no período selecionado. Dados exibidos como vieram —
 * nada é recalculado aqui.
 */
export default function CashFlowChart({ points }: { points: CashFlowPoint[] }) {
  const titleId = "fluxo-caixa-titulo";
  const first = points[0]?.month;
  const last = points[points.length - 1]?.month;
  const subtitle =
    first && last
      ? `Pela data de pagamento · ${points.length} meses, de ${formatMonthYearBR(first)} a ${formatMonthYearBR(last)}`
      : "Pela data de pagamento";
  const rows = points.map((point) => ({
    label: formatMonthYearBR(point.month),
    Receitas: point.revenue,
    Despesas: point.expenses,
    Resultado: point.result,
  }));
  const anyNegative = points.some((point) => point.result < 0);

  return (
    <SectionCard titleId={titleId} title="Fluxo de caixa" subtitle={subtitle}>
      {!hasCashFlowMovement(points) ? (
        <EmptyState>
          Não há movimentações financeiras nos meses exibidos.
        </EmptyState>
      ) : (
        <div
          className="h-72 w-full"
          role="img"
          aria-label={`Gráfico de receitas e despesas pagas por mês, com a linha do resultado, de ${formatMonthYearBR(first)} a ${formatMonthYearBR(last)}. Os valores estão na tabela "Ver dados em tabela".`}
        >
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 640, height: 288 }}
          >
            <ComposedChart
              data={rows}
              barGap={2}
              margin={{ left: 0, right: 8 }}
            >
              <CartesianGrid vertical={false} stroke="#e5e7eb" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#4b5563" }}
                axisLine={{ stroke: "#e5e7eb" }}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#4b5563" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) => compactBRL.format(value)}
                width={64}
              />
              {anyNegative && <ReferenceLine y={0} stroke="#9ca3af" />}
              <Tooltip
                content={<TooltipContent />}
                cursor={{ fill: "#f3f4f6" }}
              />
              <Legend
                wrapperStyle={{ fontSize: 12 }}
                iconType="square"
                // Texto da legenda em cor de texto (a cor da série fica só
                // no ícone): verde sobre branco não atinge 4,5:1.
                formatter={(value: string) => (
                  <span style={{ color: "#374151" }}>{value}</span>
                )}
              />
              <Bar
                dataKey="Receitas"
                fill={SERIES_COLORS.revenue}
                radius={[4, 4, 0, 0]}
                maxBarSize={20}
              />
              <Bar
                dataKey="Despesas"
                fill={SERIES_COLORS.expenses}
                radius={[4, 4, 0, 0]}
                maxBarSize={20}
              />
              <Line
                type="monotone"
                dataKey="Resultado"
                stroke={SERIES_COLORS.result}
                strokeWidth={2}
                dot={{
                  r: 4,
                  fill: SERIES_COLORS.result,
                  stroke: "#ffffff",
                  strokeWidth: 2,
                }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Alternativa textual (sempre no HTML; recolhida por padrão). */}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
          Ver dados em tabela
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">
              Fluxo de caixa mensal: receitas, despesas e resultado
            </caption>
            <thead className="text-left text-gray-500">
              <tr>
                <th scope="col" className="py-1 pr-3 font-medium">
                  Mês
                </th>
                {SERIES.map((series) => (
                  <th
                    key={series.key}
                    scope="col"
                    className="py-1 pl-3 text-right font-medium"
                  >
                    {series.key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums text-gray-800">
              {points.map((point) => (
                <tr key={point.month}>
                  <th scope="row" className="py-1 pr-3 text-left font-normal">
                    {formatMonthYearBR(point.month)}
                  </th>
                  <td className="py-1 pl-3 text-right">
                    {formatBRL(point.revenue)}
                  </td>
                  <td className="py-1 pl-3 text-right">
                    {formatBRL(point.expenses)}
                  </td>
                  <td
                    className={`py-1 pl-3 text-right ${point.result < 0 ? "text-rose-700" : ""}`}
                  >
                    {formatBRL(point.result)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </SectionCard>
  );
}
