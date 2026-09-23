"use client";

/**
 * Seletor de período único do painel financeiro.
 *
 * O caso comum — "quero ver Outubro de 2026" — é dois cliques: [Mensal] e os
 * selects de Mês e Ano. Data inicial/final só aparecem em "Personalizado",
 * e aí em DD/MM/AAAA (o `<input type="date">` do navegador mostra o formato
 * do idioma do SO, então em máquina configurada em inglês aparecia
 * MM/DD/AAAA — por isso campo com máscara, não input nativo).
 *
 * Mensal/Trimestral/Anual são os mesmos `kind` que a Rentabilidade e o
 * Dashboard executivo já usavam (`resolveDashboardPeriod`); nada foi
 * inventado aqui.
 */

import { useEffect, useState } from "react";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/utils";

export const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export type PeriodKind = "month" | "quarter" | "year" | "custom";

export interface PeriodFilterState {
  kind: PeriodKind;
  year: number;
  /** 1-12 */
  month: number;
  /** 1-4 */
  quarter: number;
  /** YYYY-MM-DD (só em "custom"). */
  from: string;
  to: string;
}

export function defaultPeriodFilters(now = new Date()): PeriodFilterState {
  return {
    kind: "month",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    quarter: Math.floor(now.getMonth() / 3) + 1,
    from: "",
    to: "",
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Último dia do mês (1-12) — sem depender de fuso: Date.UTC com dia 0 do
 * mês seguinte devolve o último dia do mês pedido. */
function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Intervalo [from, to] em YYYY-MM-DD, ambos INCLUSIVOS — é o contrato que a
 * API do Financeiro já usava (`saoPauloDateRange`). Período personalizado
 * incompleto devolve o que houver; vazio = carteira inteira.
 */
export function periodRange(state: PeriodFilterState): {
  from: string;
  to: string;
} {
  if (state.kind === "custom") return { from: state.from, to: state.to };
  if (state.kind === "year") {
    return { from: `${state.year}-01-01`, to: `${state.year}-12-31` };
  }
  const firstMonth =
    state.kind === "quarter" ? (state.quarter - 1) * 3 + 1 : state.month;
  const lastMonth = state.kind === "quarter" ? firstMonth + 2 : state.month;
  return {
    from: `${state.year}-${pad(firstMonth)}-01`,
    to: `${state.year}-${pad(lastMonth)}-${pad(lastDayOfMonth(state.year, lastMonth))}`,
  };
}

/** Rótulo curto do período, para os cards dizerem a que mês se referem. */
export function periodLabel(state: PeriodFilterState): string {
  if (state.kind === "custom") {
    if (!state.from && !state.to) return "Todo o período";
    return `${isoToBr(state.from) || "…"} a ${isoToBr(state.to) || "…"}`;
  }
  if (state.kind === "year") return String(state.year);
  if (state.kind === "quarter")
    return `${state.quarter}º trimestre de ${state.year}`;
  return `${MONTHS_PT[state.month - 1]} de ${state.year}`;
}

/** YYYY-MM-DD -> DD/MM/AAAA (string vazia quando não há data). */
export function isoToBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** DD/MM/AAAA -> YYYY-MM-DD. Devolve "" enquanto a data estiver incompleta
 * ou for inválida (31/02, por exemplo) — assim o filtro nunca dispara com
 * uma data pela metade enquanto o usuário digita. */
export function brToIso(br: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!match) return "";
  const [, day, month, year] = match;
  const dayNumber = Number(day);
  const monthNumber = Number(month);
  const yearNumber = Number(year);
  if (monthNumber < 1 || monthNumber > 12) return "";
  if (dayNumber < 1 || dayNumber > lastDayOfMonth(yearNumber, monthNumber))
    return "";
  return `${year}-${month}-${day}`;
}

/** Aplica DD/MM/AAAA sobre o que o usuário digitou (só dígitos contam). */
function maskBrDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Campo de data em DD/MM/AAAA. O texto digitado vive aqui dentro (estado
 * local) e só sobe como ISO quando a data está completa e é válida — senão
 * um campo controlado pelo ISO apagaria o que o usuário acabou de digitar
 * no primeiro dígito.
 */
function BrDateInput({
  label,
  value,
  onChange,
}: {
  label: string;
  /** YYYY-MM-DD ou "". */
  value: string;
  onChange: (iso: string) => void;
}) {
  const [text, setText] = useState(() => isoToBr(value));

  // Reflete mudanças vindas de fora (ex.: limpar filtros) sem atrapalhar a
  // digitação: só sobrescreve quando o ISO de fora difere do que está escrito.
  useEffect(() => {
    if (brToIso(text) !== value) setText(isoToBr(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder="DD/MM/AAAA"
      value={text}
      onChange={(event) => {
        const masked = maskBrDate(event.target.value);
        setText(masked);
        const iso = brToIso(masked);
        if (iso || masked === "") onChange(iso);
      }}
      className="w-36 rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
    />
  );
}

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
            label="Data inicial"
            value={value.from}
            onChange={(iso) => onChange({ ...value, from: iso })}
          />
          <span className="text-sm text-gray-400">→</span>
          <BrDateInput
            label="Data final"
            value={value.to}
            onChange={(iso) => onChange({ ...value, to: iso })}
          />
        </>
      )}

      {loading && (
        <span className="ml-auto text-xs text-gray-400">Atualizando…</span>
      )}
    </div>
  );
}
