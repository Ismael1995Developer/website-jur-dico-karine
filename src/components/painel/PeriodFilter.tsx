"use client";

/**
 * Seletor de período único do painel financeiro.
 *
 * O caso comum — "quero ver Outubro de 2026" — é dois cliques: [Mensal] e os
 * selects de Mês e Ano. Data inicial/final só aparecem em "Personalizado",
 * e aí em DD/MM/AAAA (o `<input type="date">` do navegador mostra o formato
 * do idioma do SO, então em máquina configurada em inglês aparecia
 * MM/DD/AAAA — por isso o campo central `BrDateInput`, não input nativo).
 *
 * Mensal/Trimestral/Anual são os mesmos `kind` que a Rentabilidade e o
 * Dashboard executivo já usavam (`resolveDashboardPeriod`); nada foi
 * inventado aqui.
 */

import { BrDateInput } from "@/components/ui/BrDateInput";
import { Select } from "@/components/ui/Select";
import {
  MONTHS_PT,
  type PeriodFilterState,
  type PeriodKind,
} from "@/lib/financeiro/period-filter";
import { cn } from "@/lib/utils";

// Estado e cálculo do período ficam em `lib/financeiro/period-filter`: este
// arquivo é "use client", e função exportada daqui não pode ser chamada no
// servidor. Importe de lá, não daqui — este arquivo só exporta o componente.

const KIND_OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: "month", label: "Mensal" },
  { value: "quarter", label: "Trimestral" },
  { value: "year", label: "Anual" },
  { value: "custom", label: "Personalizado" },
];

export default function PeriodFilter({
  value,
  onChange,
  loading,
  className,
}: {
  value: PeriodFilterState;
  onChange: (next: PeriodFilterState) => void;
  loading?: boolean;
  className?: string;
}) {
  // Janela de anos: 4 anos para trás e 4 para frente, porque acordo é
  // sempre para o futuro — parcela vencendo em 2030 precisa ser consultável.
  const baseYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 9 }, (_, i) => baseYear - 4 + i);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="flex overflow-hidden rounded-lg border border-gray-200">
        {KIND_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange({ ...value, kind: option.value })}
            className={cn(
              "px-3 py-1.5 text-sm font-medium transition-colors",
              value.kind === option.value
                ? "bg-brand-primary text-white"
                : "bg-white text-gray-600 hover:bg-gray-50",
            )}
            aria-pressed={value.kind === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>

      {value.kind === "month" && (
        <Select
          aria-label="Mês"
          compact
          placeholder=""
          value={String(value.month)}
          onChange={(event) =>
            onChange({ ...value, month: Number(event.target.value) })
          }
        >
          {MONTHS_PT.map((label, index) => (
            <option key={label} value={index + 1}>
              {label}
            </option>
          ))}
        </Select>
      )}

      {value.kind === "quarter" && (
        <Select
          aria-label="Trimestre"
          compact
          placeholder=""
          value={String(value.quarter)}
          onChange={(event) =>
            onChange({ ...value, quarter: Number(event.target.value) })
          }
        >
          <option value="1">1º trimestre</option>
          <option value="2">2º trimestre</option>
          <option value="3">3º trimestre</option>
          <option value="4">4º trimestre</option>
        </Select>
      )}

      {value.kind !== "custom" && (
        <Select
          aria-label="Ano"
          compact
          placeholder=""
          value={String(value.year)}
          onChange={(event) =>
            onChange({ ...value, year: Number(event.target.value) })
          }
        >
          {yearOptions.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </Select>
      )}

      {value.kind === "custom" && (
        <>
          <BrDateInput
            aria-label="Data inicial"
            value={value.from}
            onChange={(iso) => onChange({ ...value, from: iso })}
            className="w-36 rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
          <span className="text-sm text-gray-400">→</span>
          <BrDateInput
            aria-label="Data final"
            value={value.to}
            onChange={(iso) => onChange({ ...value, to: iso })}
            className="w-36 rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </>
      )}

      {loading && (
        <span className="ml-auto text-xs text-gray-400">Atualizando…</span>
      )}
    </div>
  );
}
