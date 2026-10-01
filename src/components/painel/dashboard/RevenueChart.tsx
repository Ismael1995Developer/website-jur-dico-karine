"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL } from "@/lib/financeiro/labels";
import type { MonthlyFinancePoint } from "@/lib/dashboard/executive-repository";
import { formatMonthYearBR } from "@/lib/datas";

const RECEITA_COLOR = "#059669"; // emerald-600 — validado (ver skill dataviz)
const DESPESA_COLOR = "#dc2626"; // red-600

const compactBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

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
      <p className="mb-1 font-medium text-gray-900">{label}</p>
      {payload.map((item) => (
        <p key={item.name} style={{ color: item.color }}>
          {item.name}: {formatBRL(item.value)}
        </p>
      ))}
    </div>
  );
}

/** Gráfico de receita x despesas por mês (Épico 04.1) — cobre o período do
 * filtro global (12 meses no ano, 3 no trimestre, últimos 6 no mês). */
export default function RevenueChart({
  data,
}: {
  data: MonthlyFinancePoint[];
}) {
  const chartData = data.map((point) => ({
    // Eixo mensal no padrão brasileiro MM/AAAA (ex.: 09/2026).
    label: formatMonthYearBR({ year: point.year, month: point.month }),
    Receita: point.receita,
    Despesas: point.despesas,
  }));
  const hasData = data.some((point) => point.receita > 0 || point.despesas > 0);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-900">
        Receita e despesas por mês
      </h3>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-gray-400">
          Sem lançamentos pagos neste período.
        </p>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label="Gráfico de barras comparando receita e despesas mensais"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={2}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e5e7eb"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#6b7280" }}
                axisLine={{ stroke: "#e5e7eb" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#6b7280" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) => compactBRL.format(value)}
                width={56}
              />
              <Tooltip
                content={<TooltipContent />}
                cursor={{ fill: "#f3f4f6" }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="Receita"
                fill={RECEITA_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="Despesas"
                fill={DESPESA_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
