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
import type { MonthlyCommercialPoint } from "@/lib/dashboard/executive-repository";
import { formatMonthYearBR } from "@/lib/datas";

const CLIENTES_COLOR = "#2563eb"; // blue-600 — validado (ver skill dataviz)
const CONTRATOS_COLOR = "#059669"; // emerald-600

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
          {item.name}: {item.value}
        </p>
      ))}
    </div>
  );
}

/** Novos clientes x contratos fechados por mês (Épico 04.2/04.3). */
export default function CommercialChart({
  data,
}: {
  data: MonthlyCommercialPoint[];
}) {
  const chartData = data.map((point) => ({
    // Eixo mensal no padrão brasileiro MM/AAAA (ex.: 09/2026).
    label: formatMonthYearBR({ year: point.year, month: point.month }),
    "Novos clientes": point.novosClientes,
    "Contratos fechados": point.contratosFechados,
  }));
  const hasData = data.some(
    (point) => point.novosClientes > 0 || point.contratosFechados > 0,
  );

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-900">
        Novos clientes e contratos fechados
      </h3>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-gray-400">
          Sem clientes cadastrados neste período.
        </p>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label="Gráfico de barras comparando novos clientes e contratos fechados por mês"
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
                allowDecimals={false}
                width={32}
              />
              <Tooltip
                content={<TooltipContent />}
                cursor={{ fill: "#f3f4f6" }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="Novos clientes"
                fill={CLIENTES_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="Contratos fechados"
                fill={CONTRATOS_COLOR}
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
