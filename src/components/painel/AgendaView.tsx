"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  Gavel,
  MapPin,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  List,
  CalendarRange,
  UserSquare2,
  UsersRound,
  Video,
  Plus,
  Kanban,
} from "lucide-react";
import type { AgendaItem, AgendaEventItem } from "@/lib/agenda/repository";
import {
  AGENDA_CATEGORY_LABELS,
  AGENDA_STATUS_CLASS,
  AGENDA_STATUS_LABELS,
  type AgendaCategory,
  type AgendaStatus,
} from "@/lib/agenda/labels";
import { NewEventModal } from "./agenda/NewEventModal";
import { EventDetailModal } from "./agenda/EventDetailModal";
import { EditEventModal } from "./agenda/EditEventModal";
import { KanbanBoard } from "./agenda/KanbanBoard";
import { AgendaFiltersBar } from "./agenda/AgendaFiltersBar";
import {
  EMPTY_FILTERS,
  agendaItemDayKey,
  isDateOnlyAgendaItem,
  matchesFilters,
  type AgendaFilterState,
} from "@/lib/agenda/filters";
import { AGENDA_CATEGORIES } from "@/lib/agenda/labels";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatLongDateBR, formatTimeBR, saoPauloDateKey } from "@/lib/datas";
import { calendarCellDateKey } from "@/lib/datas";

/* --------------------------- Aparência por tipo --------------------------- */

type Kind = AgendaItem["kind"];

const KIND_STYLE: Record<
  Kind,
  { dot: string; chip: string; icon: typeof Gavel; label: string }
> = {
  prazo: {
    dot: "bg-amber-500",
    chip: "bg-amber-100 text-amber-700",
    icon: CalendarClock,
    label: "Prazo",
  },
  audiencia: {
    dot: "bg-purple-500",
    chip: "bg-purple-100 text-purple-700",
    icon: Gavel,
    label: "Audiência",
  },
  agendamento: {
    dot: "bg-emerald-500",
    chip: "bg-emerald-100 text-emerald-700",
    icon: UserSquare2,
    label: "Agendamento",
  },
  google_event: {
    dot: "bg-sky-500",
    chip: "bg-sky-100 text-sky-700",
    icon: CalendarDays,
    label: "Google",
  },
  agenda_event: {
    dot: "bg-indigo-500",
    chip: "bg-indigo-100 text-indigo-700",
    icon: UsersRound,
    label: "Reunião/Outro",
  },
};

const DEADLINE_BADGE: Record<string, { label: string; cls: string }> = {
  vencido: { label: "Vencido", cls: "bg-red-100 text-red-700" },
  urgente: { label: "Urgente", cls: "bg-orange-100 text-orange-700" },
  proximo: { label: "Próximo", cls: "bg-amber-100 text-amber-700" },
  no_prazo: { label: "No prazo", cls: "bg-gray-100 text-gray-600" },
  concluido: { label: "Concluído", cls: "bg-emerald-100 text-emerald-700" },
};

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = [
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

/* ------------------------------- Datas ------------------------------- */

/** "YYYY-MM-DD" (dia da grade do calendário) → Date local do navegador.
 * Só para montar a grade; o dia de cada ITEM vem de `agendaItemDayKey`
 * (dia civil / dia de São Paulo), nunca do fuso do navegador. */
function toLocalDate(iso: string): Date {
  if (!iso.includes("T")) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1);
  }
  return new Date(iso);
}

/** Hora do item em São Paulo; prazo e dia inteiro não têm hora. */
function timeOf(item: AgendaItem): string {
  return isDateOnlyAgendaItem(item) ? "Dia inteiro" : formatTimeBR(item.date);
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "agora mesmo";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `há ${days}d`;
}

/* ------------------------------- Linha ------------------------------- */

function AgendaRow({
  item,
  onOpen,
}: {
  item: AgendaItem;
  onOpen: (item: AgendaItem) => void;
}) {
  const style = KIND_STYLE[item.kind];
  const Icon = style.icon;
  const hasMeet = item.kind === "google_event" && Boolean(item.meetLink);
  const isOnline =
    hasMeet ||
    (item.kind === "agendamento" && item.modality === "online") ||
    (item.kind === "agenda_event" && item.modality === "online");

  const subtitle =
    item.kind === "google_event"
      ? "Google Agenda"
      : item.kind === "agendamento"
        ? `${item.location ?? "Consulta"}${item.area ? ` · ${item.area}` : ""}`
        : item.kind === "agenda_event"
          ? (item.responsibleName ??
            AGENDA_CATEGORY_LABELS[item.category as AgendaCategory] ??
            "—")
          : (item.clientName ?? "—");

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
    >
      <span className={`shrink-0 p-2 rounded-lg ${style.chip}`}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">
          {item.title}
          <span className="text-gray-400 font-normal"> · {timeOf(item)}</span>
        </p>
        <p className="text-xs text-gray-400 truncate flex items-center gap-1">
          <span className="truncate">
            {subtitle}
            {item.processNumber ? ` · ${item.processNumber}` : null}
          </span>
          {isOnline && (
            <span className="inline-flex items-center gap-0.5 text-emerald-600">
              · <Video className="w-3 h-3" /> {hasMeet ? "Meet" : "Online"}
            </span>
          )}
          {!isOnline && item.kind !== "agendamento" && item.location ? (
            <span className="inline-flex items-center gap-0.5">
              · <MapPin className="w-3 h-3" /> {item.location}
            </span>
          ) : null}
        </p>
      </div>
      {item.kind === "google_event" ? (
        <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-sky-50 text-sky-700">
          Google <ExternalLink className="w-3 h-3" />
        </span>
      ) : item.kind === "prazo" && DEADLINE_BADGE[item.status] ? (
        <span
          className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${DEADLINE_BADGE[item.status].cls}`}
        >
          {DEADLINE_BADGE[item.status].label}
        </span>
      ) : item.kind === "agendamento" ? (
        <span
          className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${
            item.status === "CONFIRMADO"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {item.status === "CONFIRMADO" ? "Confirmado" : "Novo"}
        </span>
      ) : item.kind === "agenda_event" ? (
        <span
          className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${AGENDA_STATUS_CLASS[item.status as AgendaStatus] ?? "bg-gray-100 text-gray-600"}`}
        >
          {AGENDA_STATUS_LABELS[item.status as AgendaStatus] ?? item.status}
        </span>
      ) : null}
    </button>
  );
}

/* ------------------------------ Calendário ---------------------------- */

function MonthGrid({
  cursor,
  byDay,
  selected,
  onSelect,
}: {
  cursor: { year: number; month: number };
  byDay: Map<string, AgendaItem[]>;
  selected: string;
  onSelect: (key: string) => void;
}) {
  const todayKey = saoPauloDateKey();
  const first = new Date(cursor.year, cursor.month, 1);
  const gridStart = new Date(first);
  gridStart.setDate(1 - first.getDay());

  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-gray-400"
          >
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d) => {
          const key = calendarCellDateKey(d);
          const inMonth = d.getMonth() === cursor.month;
          const isToday = key === todayKey;
          const isSelected = key === selected;
          const items = byDay.get(key) ?? [];
          const kinds = Array.from(new Set(items.map((i) => i.kind)));

          return (
            <button
              type="button"
              key={key}
              onClick={() => onSelect(key)}
              className={`min-h-[76px] border-b border-r border-gray-100 p-1.5 text-left transition-colors ${
                inMonth ? "bg-white" : "bg-gray-50/60"
              } ${isSelected ? "ring-2 ring-inset ring-primary/60" : "hover:bg-gray-50"}`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                    isToday
                      ? "bg-primary text-white"
                      : inMonth
                        ? "text-gray-700"
                        : "text-gray-300"
                  }`}
                >
                  {d.getDate()}
                </span>
                {items.length > 0 && (
                  <span className="text-[10px] font-semibold text-gray-400">
                    {items.length}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap gap-0.5">
                {kinds.map((k) => (
                  <span
                    key={k}
                    className={`h-1.5 w-1.5 rounded-full ${KIND_STYLE[k].dot}`}
                    title={KIND_STYLE[k].label}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------- View -------------------------------- */

export default function AgendaView() {
  const [items, setItems] = useState<AgendaItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const requestInFlight = useRef(false);
  const [view, setView] = useState<"mes" | "lista" | "kanban">("mes");
  const [newEventOpen, setNewEventOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<AgendaItem | null>(null);
  const [editItem, setEditItem] = useState<AgendaEventItem | null>(null);
  const [googleStatus, setGoogleStatus] = useState<{
    connected: boolean;
    lastSyncedAt: string | null;
    lastSyncError: string | null;
  } | null>(null);
  const [filters, setFilters] = useState<AgendaFilterState>(EMPTY_FILTERS);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCurrentUserId(d?.user?.id ?? null))
      .catch(() => {});
  }, []);

  const openItem = useCallback((item: AgendaItem) => {
    if (item.kind === "agenda_event") setEditItem(item);
    else setDetailItem(item);
  }, []);
  // "Hoje" é o dia de São Paulo, não o do navegador.
  const [selected, setSelected] = useState(() => saoPauloDateKey());
  const [cursor, setCursor] = useState(() => {
    const [year, month] = saoPauloDateKey().split("-").map(Number);
    return { year, month: month - 1 };
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialView = params.get("view");
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const category = params.get("category") ?? "";
    if (
      initialView === "mes" ||
      initialView === "lista" ||
      initialView === "kanban"
    ) {
      setView(initialView);
    }
    setFilters((current) => ({
      ...current,
      from,
      to,
      category: AGENDA_CATEGORIES.some((item) => item === category)
        ? category
        : "",
      onlyLate: params.get("late") === "true",
    }));
    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      const [year, month] = from.split("-").map(Number);
      setCursor({ year, month: month - 1 });
      setSelected(from);
    }
  }, []);

  const load = useCallback(async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setRefreshing(true);
    setLoadError("");
    try {
      const res = await fetch("/api/painel/agenda", { cache: "no-store" });
      if (!res.ok) throw new Error("Não foi possível carregar a agenda.");
      const d = await res.json();
      setItems(d.items ?? []);
      setGoogleStatus(d?.google ?? null);
    } catch {
      setLoadError("Não foi possível carregar a agenda. Tente novamente.");
    } finally {
      setRefreshing(false);
      requestInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    // Recarrega ao voltar o foco à aba (mantém a agenda fresca).
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const filteredItems = useMemo(
    () =>
      (items ?? []).filter((it) => matchesFilters(it, filters, currentUserId)),
    [items, filters, currentUserId],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const it of filteredItems) {
      const key = agendaItemDayKey(it);
      const arr = map.get(key);
      if (arr) arr.push(it);
      else map.set(key, [it]);
    }
    return map;
  }, [filteredItems]);

  const selectedItems = byDay.get(selected) ?? [];

  const goMonth = (delta: number) => {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };
  const goToday = () => {
    const today = saoPauloDateKey();
    const [year, month] = today.split("-").map(Number);
    setCursor({ year, month: month - 1 });
    setSelected(today);
  };

  if (items === null && loadError) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p role="alert" className="text-sm font-medium text-red-700">
          {loadError}
        </p>
        <Button variant="outline" onClick={load} loading={refreshing}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (items === null) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-20 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando agenda…
      </div>
    );
  }

  // Visão "Lista": agrupada por dia, cronológica (comportamento antigo).
  const groups: { key: string; date: Date; items: AgendaItem[] }[] = [];
  for (const it of filteredItems) {
    const key = agendaItemDayKey(it);
    const d = toLocalDate(key);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(it);
    else groups.push({ key, date: d, items: [it] });
  }

  return (
    <div className="space-y-5">
      {/* Controles */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-2">
          <SegmentedControl
            ariaLabel="Visualização da agenda"
            value={view}
            onChange={setView}
            options={[
              {
                value: "mes",
                label: "Mês",
                icon: <CalendarRange className="w-4 h-4" />,
              },
              {
                value: "lista",
                label: "Lista",
                icon: <List className="w-4 h-4" />,
              },
              {
                value: "kanban",
                label: "Kanban",
                icon: <Kanban className="w-4 h-4" />,
              },
            ]}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={load}
            title="Atualizar"
            loading={refreshing}
          >
            {!refreshing && <RefreshCw className="w-4 h-4" />}
            Atualizar
          </Button>
          <Button size="sm" onClick={() => setNewEventOpen(true)}>
            <Plus className="w-4 h-4" /> Novo evento
          </Button>
        </div>
      </div>

      {googleStatus && (
        <p
          className={`text-xs flex items-center gap-1.5 ${
            !googleStatus.connected
              ? "text-gray-400"
              : googleStatus.lastSyncError
                ? "text-red-600"
                : "text-gray-400"
          }`}
        >
          {!googleStatus.connected
            ? "Google Agenda não conectado — conecte em Configurações para importar eventos."
            : googleStatus.lastSyncError
              ? `Falha ao sincronizar com o Google: ${googleStatus.lastSyncError}`
              : googleStatus.lastSyncedAt
                ? `Google Agenda sincronizado ${timeAgo(googleStatus.lastSyncedAt)}.`
                : null}
        </p>
      )}

      {/* Legenda */}
      <div className="flex flex-wrap gap-3 text-xs text-gray-500">
        {(Object.keys(KIND_STYLE) as Kind[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${KIND_STYLE[k].dot}`} />
            {KIND_STYLE[k].label}
          </span>
        ))}
      </div>

      {view !== "kanban" && (
        <AgendaFiltersBar
          filters={filters}
          onChange={setFilters}
          resultCount={filteredItems.length}
        />
      )}

      {view === "mes" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Calendário */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="rounded-lg bg-gray-50 px-3 py-1.5 text-lg font-bold tracking-tight text-gray-900 capitalize sm:text-xl">
                {MONTHS[cursor.month]} {cursor.year}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => goMonth(-1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => goMonth(1)}
                  className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <MonthGrid
              cursor={cursor}
              byDay={byDay}
              selected={selected}
              onSelect={setSelected}
            />
          </div>

          {/* Dia selecionado */}
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-gray-800 capitalize">
              {formatLongDateBR(selected, { year: false })}
            </h2>
            {selectedItems.length === 0 ? (
              <div className="border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
                <CalendarClock className="w-6 h-6" />
                Nada neste dia.
                <button
                  type="button"
                  onClick={() => setNewEventOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 text-primary font-medium hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Novo evento
                </button>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                {selectedItems.map((item) => (
                  <AgendaRow
                    key={`${item.kind}-${item.id}`}
                    item={item}
                    onOpen={openItem}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : view === "kanban" ? (
        <KanbanBoard />
      ) : filteredItems.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <CalendarClock className="w-6 h-6" />
          {items && items.length > 0
            ? "Nenhum item corresponde aos filtros."
            : "Nenhum prazo, audiência, agendamento ou evento em aberto."}
        </div>
      ) : (
        <div className="space-y-6 max-w-3xl">
          {groups.map((group) => (
            <div key={group.key}>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2 capitalize">
                {formatLongDateBR(group.key, { year: false })}
              </p>
              <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                {group.items.map((item) => (
                  <AgendaRow
                    key={`${item.kind}-${item.id}`}
                    item={item}
                    onOpen={openItem}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {newEventOpen && (
        <NewEventModal
          defaultDate={selected}
          onClose={() => setNewEventOpen(false)}
          onCreated={load}
        />
      )}
      {detailItem && (
        <EventDetailModal
          item={detailItem}
          onClose={() => setDetailItem(null)}
        />
      )}
      {editItem && (
        <EditEventModal
          item={editItem}
          onClose={() => setEditItem(null)}
          onSaved={load}
          onDeleted={load}
        />
      )}
    </div>
  );
}
