"use client";

/**
 * Calendário de seleção de dia, usado no popover do `BrDateInput`
 * (`withCalendar`). Trabalha só com dias civis "YYYY-MM-DD" — a grade é
 * montada com aritmética UTC pura, então o fuso do navegador nunca desloca
 * o dia clicado.
 */

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isValidDateKey, saoPauloDateKey } from "@/lib/datas";
import { cn } from "@/lib/utils";

export const MONTH_NAMES_BR = [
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
] as const;

const WEEKDAYS_BR = ["D", "S", "T", "Q", "Q", "S", "S"] as const;
const WEEKDAY_LABELS_BR = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function monthDateKey(year: number, month0: number, day: number) {
  return `${year}-${pad(month0 + 1)}-${pad(day)}`;
}

/** Células do mês (domingo primeiro): `null` = espaço antes do dia 1. */
export function buildCalendarMonth(
  year: number,
  month0: number,
): (string | null)[] {
  const firstWeekday = new Date(Date.UTC(year, month0, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(monthDateKey(year, month0, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Soma meses a um par ano/mês (mês 0–11). */
export function shiftMonth(year: number, month0: number, delta: number) {
  const total = year * 12 + month0 + delta;
  return { year: Math.floor(total / 12), month0: ((total % 12) + 12) % 12 };
}

function parseKey(key: string): { year: number; month0: number } | null {
  if (!isValidDateKey(key)) return null;
  return { year: Number(key.slice(0, 4)), month0: Number(key.slice(5, 7)) - 1 };
}

export interface DateCalendarProps {
  /** Dia selecionado "YYYY-MM-DD" ou "". */
  value: string;
  onSelect: (value: string) => void;
  onClear?: () => void;
  /** Foco inicial no dia selecionado (ou hoje) ao abrir. */
  autoFocus?: boolean;
  className?: string;
}

export function DateCalendar({
  value,
  onSelect,
  onClear,
  autoFocus,
  className,
}: DateCalendarProps) {
  const today = saoPauloDateKey();
  const initial = parseKey(value) ?? parseKey(today)!;
  const [view, setView] = React.useState(initial);
  const [focusKey, setFocusKey] = React.useState(
    isValidDateKey(value) ? value : today,
  );
  const gridRef = React.useRef<HTMLDivElement>(null);
  const shouldFocus = React.useRef(Boolean(autoFocus));

  React.useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${focusKey}"]`)
      ?.focus();
  }, [focusKey, view]);

  const cells = buildCalendarMonth(view.year, view.month0);
  const currentYear = Number(today.slice(0, 4));
  const minYear = Math.min(1900, view.year);
  const maxYear = Math.max(currentYear + 15, view.year);
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y--) years.push(y);

  function moveFocus(deltaDays: number) {
    const base = new Date(`${focusKey}T00:00:00Z`);
    base.setUTCDate(base.getUTCDate() + deltaDays);
    const next = base.toISOString().slice(0, 10);
    const parsed = parseKey(next)!;
    shouldFocus.current = true;
    setView(parsed);
    setFocusKey(next);
  }

  function onGridKeyDown(event: React.KeyboardEvent) {
    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const delta = deltas[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    moveFocus(delta);
  }

  const navButton =
    "inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary/30";
  const monthSelect =
    "rounded-md border border-gray-200 bg-white px-1.5 py-1 text-sm font-medium text-gray-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25";

  return (
    <div className={cn("w-72 select-none p-3", className)}>
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          className={navButton}
          aria-label="Mês anterior"
          onClick={() => setView((v) => shiftMonth(v.year, v.month0, -1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1">
          <select
            aria-label="Mês"
            className={monthSelect}
            value={view.month0}
            onChange={(e) =>
              setView((v) => ({ ...v, month0: Number(e.target.value) }))
            }
          >
            {MONTH_NAMES_BR.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Ano"
            className={monthSelect}
            value={view.year}
            onChange={(e) =>
              setView((v) => ({ ...v, year: Number(e.target.value) }))
            }
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className={navButton}
          aria-label="Próximo mês"
          onClick={() => setView((v) => shiftMonth(v.year, v.month0, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs font-medium text-gray-400">
        {WEEKDAYS_BR.map((d, i) => (
          <abbr
            key={i}
            title={WEEKDAY_LABELS_BR[i]}
            className="py-1 no-underline"
          >
            {d}
          </abbr>
        ))}
      </div>

      <div
        ref={gridRef}
        role="grid"
        aria-label={`${MONTH_NAMES_BR[view.month0]} de ${view.year}`}
        className="grid grid-cols-7 gap-0.5"
        onKeyDown={onGridKeyDown}
      >
        {cells.map((key, index) => {
          if (!key) return <span key={`vazio-${index}`} aria-hidden />;
          const selected = key === value;
          const isToday = key === today;
          const focusable =
            key === focusKey ||
            (!cells.includes(focusKey) && key.endsWith("-01"));
          return (
            <button
              key={key}
              type="button"
              data-day={key}
              tabIndex={focusable ? 0 : -1}
              aria-pressed={selected}
              aria-label={`${Number(key.slice(8))} de ${MONTH_NAMES_BR[view.month0]} de ${view.year}`}
              onClick={() => onSelect(key)}
              onFocus={() => setFocusKey(key)}
              className={cn(
                "h-9 rounded-md text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40",
                selected
                  ? "bg-primary font-semibold text-white hover:bg-primary-dark"
                  : "text-gray-700 hover:bg-gray-100",
                !selected &&
                  isToday &&
                  "font-semibold text-primary-dark ring-1 ring-primary/40",
              )}
            >
              {Number(key.slice(8))}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2">
        <button
          type="button"
          onClick={() => onSelect(today)}
          className="rounded-md px-2 py-1 text-sm font-medium text-primary-dark hover:bg-gray-100"
        >
          Hoje
        </button>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
          >
            Limpar
          </button>
        )}
      </div>
    </div>
  );
}

export default DateCalendar;
