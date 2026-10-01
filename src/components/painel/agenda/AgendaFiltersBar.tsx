"use client";

import { useEffect, useState } from "react";
import { Filter, Search, X } from "lucide-react";
import {
  AGENDA_CATEGORIES,
  AGENDA_CATEGORY_LABELS,
  AGENDA_ORIGIN_LABELS,
  AGENDA_ORIGINS,
  AGENDA_STATUS_LABELS,
  AGENDA_STATUSES,
} from "@/lib/agenda/labels";
import {
  EMPTY_FILTERS,
  countActiveFilters,
  type AgendaFilterState,
} from "@/lib/agenda/filters";
import { fetchActiveUsers, type BasicUser } from "./pickers";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";

const selectCls =
  "rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30";

export function AgendaFiltersBar({
  filters,
  onChange,
  resultCount,
}: {
  filters: AgendaFilterState;
  onChange: (f: AgendaFilterState) => void;
  resultCount: number;
}) {
  const [users, setUsers] = useState<BasicUser[]>([]);
  useEffect(() => {
    fetchActiveUsers().then(setUsers);
  }, []);

  const set = <K extends keyof AgendaFilterState>(
    key: K,
    value: AgendaFilterState[K],
  ) => onChange({ ...filters, [key]: value });

  const active = countActiveFilters(filters);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            value={filters.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Buscar por título ou descrição…"
            className={`${selectCls} w-full pl-8`}
          />
        </div>
        <BrDateInput
          value={filters.from}
          onChange={(value) => set("from", value)}
          className={selectCls}
          aria-label="De"
        />
        <BrDateInput
          value={filters.to}
          onChange={(value) => set("to", value)}
          className={selectCls}
          aria-label="Até"
        />
        <FilterSelect
          value={filters.category}
          onChange={(e) => set("category", e.target.value)}
          aria-label="Categoria"
          placeholder="Categoria (todas)"
        >
          {AGENDA_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {AGENDA_CATEGORY_LABELS[c]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={filters.origin}
          onChange={(e) => set("origin", e.target.value)}
          aria-label="Origem"
          placeholder="Origem (todas)"
        >
          {AGENDA_ORIGINS.map((o) => (
            <option key={o} value={o}>
              {AGENDA_ORIGIN_LABELS[o]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={filters.status}
          onChange={(e) => set("status", e.target.value)}
          aria-label="Status"
          placeholder="Status (todos)"
        >
          {AGENDA_STATUSES.map((s) => (
            <option key={s} value={s}>
              {AGENDA_STATUS_LABELS[s]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={filters.priority}
          onChange={(e) => set("priority", e.target.value)}
          aria-label="Prioridade"
          placeholder="Prioridade (todas)"
        >
          <option value="baixa">Baixa</option>
          <option value="normal">Normal</option>
          <option value="alta">Alta</option>
          <option value="urgente">Urgente</option>
        </FilterSelect>
        <FilterSelect
          value={filters.responsibleId}
          onChange={(e) =>
            set("responsibleId", e.target.value ? Number(e.target.value) : "")
          }
          aria-label="Responsável"
          placeholder="Responsável (todos)"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={filters.reminder}
          onChange={(e) =>
            set("reminder", e.target.value as AgendaFilterState["reminder"])
          }
          aria-label="Lembrete"
          placeholder="Lembrete (todos)"
        >
          <option value="com">Com lembrete</option>
          <option value="sem">Sem lembrete</option>
        </FilterSelect>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-gray-600">
          <input
            type="checkbox"
            checked={filters.onlyMine}
            onChange={(e) => set("onlyMine", e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-primary/40"
          />
          Meus itens
        </label>
        <label className="flex items-center gap-1.5 text-xs text-gray-600">
          <input
            type="checkbox"
            checked={filters.onlyLate}
            onChange={(e) => set("onlyLate", e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 text-primary focus:ring-primary/40"
          />
          Atrasados
        </label>

        <div className="flex-1" />

        <span className="inline-flex items-center gap-1 text-xs text-gray-400">
          <Filter className="w-3.5 h-3.5" />
          {active > 0 ? `${active} filtro(s) ativo(s)` : "Sem filtros"} ·{" "}
          {resultCount} resultado(s)
        </span>
        {active > 0 && (
          <Button
            variant="link"
            size="sm"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="gap-1 text-xs"
          >
            <X className="w-3.5 h-3.5" /> Limpar filtros
          </Button>
        )}
      </div>
    </div>
  );
}
