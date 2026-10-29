"use client";

import { useEffect, useState } from "react";
import { Select } from "@/components/ui/Select";
import { AREA_LABELS } from "@/lib/processos/labels";
import { PROCESS_AREAS } from "@/lib/processos/types";
import {
  MARKETING_CHANNELS,
  MARKETING_CHANNEL_LABELS,
} from "@/lib/marketing/channels";
import PeriodFilter from "@/components/painel/PeriodFilter";
import {
  defaultPeriodFilters,
  type PeriodFilterState,
} from "@/lib/financeiro/period-filter";

/** O período é exatamente o `PeriodFilterState` compartilhado (mesmo
 * seletor da tela do Financeiro) + os filtros que só existem aqui. */
export interface RentabilidadeFilterState extends PeriodFilterState {
  responsibleId: string;
  area: string;
  channel: string;
}

export function defaultRentabilidadeFilters(): RentabilidadeFilterState {
  return {
    ...defaultPeriodFilters(),
    responsibleId: "",
    area: "",
    channel: "",
  };
}

export function rentabilidadeFiltersToQuery(
  filters: RentabilidadeFilterState,
): URLSearchParams {
  const params = new URLSearchParams({ kind: filters.kind });
  if (filters.kind === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  } else {
    params.set("year", String(filters.year));
    if (filters.kind === "month") params.set("month", String(filters.month));
    if (filters.kind === "quarter")
      params.set("quarter", String(filters.quarter));
  }
  if (filters.responsibleId) params.set("responsibleId", filters.responsibleId);
  if (filters.area) params.set("area", filters.area);
  if (filters.channel) params.set("channel", filters.channel);
  return params;
}

export default function RentabilidadeFilterBar({
  value,
  onChange,
  loading,
  hidePeriod = false,
}: {
  value: RentabilidadeFilterState;
  onChange: (value: RentabilidadeFilterState) => void;
  loading?: boolean;
  /** Embutida no Financeiro, a Rentabilidade herda o período da página —
   * mostrar um segundo seletor só confundiria (dois períodos na mesma tela). */
  hidePeriod?: boolean;
}) {
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);

  useEffect(() => {
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
      {!hidePeriod && (
        <PeriodFilter
          value={value}
          onChange={(next) => onChange({ ...value, ...next })}
          loading={loading}
        />
      )}

      <div
        className={
          hidePeriod
            ? "flex flex-wrap items-center gap-2"
            : "flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3"
        }
      >
        <Select
          aria-label="Responsável"
          compact
          placeholder="Todos os responsáveis"
          value={value.responsibleId}
          onChange={(e) =>
            onChange({ ...value, responsibleId: e.target.value })
          }
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Área jurídica"
          compact
          placeholder="Todas as áreas"
          value={value.area}
          onChange={(e) => onChange({ ...value, area: e.target.value })}
        >
          {PROCESS_AREAS.map((a) => (
            <option key={a} value={a}>
              {AREA_LABELS[a]}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Canal de aquisição"
          compact
          placeholder="Todos os canais"
          value={value.channel}
          onChange={(e) => onChange({ ...value, channel: e.target.value })}
        >
          {MARKETING_CHANNELS.map((c) => (
            <option key={c} value={c}>
              {MARKETING_CHANNEL_LABELS[c]}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
