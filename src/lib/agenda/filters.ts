/**
 * Filtros da Agenda (Mês/Lista/Kanban) — leitura uniforme de campos que só
 * existem em alguns `kind`s (categoria/origem/responsável/prioridade/
 * lembrete) + a função de correspondência usada pelos 3 modos de exibição.
 */

import type { AgendaItem } from "./repository";
import type { KanbanCardItem } from "./kanban-repository";
import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { dateOnlyKey, isPastDateOnly, saoPauloDateKey } from "@/lib/datas";

function agendaDateKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return dateKeyInSaoPaulo(new Date(value));
}

export interface AgendaFilterState {
  q: string;
  from: string; // YYYY-MM-DD ou ""
  to: string; // YYYY-MM-DD ou ""
  category: string; // "" = todas
  origin: string; // "" | INTERNO | GOOGLE
  responsibleId: number | "";
  status: string; // "" = todos
  priority: string; // "" = todas
  clientId: number | "";
  processId: number | "";
  onlyMine: boolean;
  onlyLate: boolean;
  reminder: "" | "com" | "sem";
}

export const EMPTY_FILTERS: AgendaFilterState = {
  q: "",
  from: "",
  to: "",
  category: "",
  origin: "",
  responsibleId: "",
  status: "",
  priority: "",
  clientId: "",
  processId: "",
  onlyMine: false,
  onlyLate: false,
  reminder: "",
};

export function categoryOf(item: AgendaItem): string {
  switch (item.kind) {
    case "prazo":
      return "PRAZO";
    case "audiencia":
      return "AUDIENCIA";
    case "agendamento":
      return "AGENDAMENTO";
    case "agenda_event":
      return item.category;
    case "google_event":
      return "OUTRO";
  }
}

export function originOf(item: AgendaItem): string {
  if (item.kind === "agenda_event") return item.origin;
  if (item.kind === "google_event") return "GOOGLE";
  return "INTERNO";
}

export function priorityOf(item: AgendaItem): string {
  if (item.kind === "google_event") return "normal";
  return item.priority;
}

export function responsibleIdOf(item: AgendaItem): number | null {
  if (
    item.kind === "prazo" ||
    item.kind === "audiencia" ||
    item.kind === "agenda_event"
  ) {
    return item.responsibleId;
  }
  return null;
}

export function clientIdOf(item: AgendaItem): number | null {
  if (item.kind === "agenda_event") return item.clientId;
  return null;
}

export function hasReminderOf(item: AgendaItem): boolean {
  return item.kind === "agenda_event" && item.hasReminder;
}

export function isLateItem(item: AgendaItem, now = new Date()): boolean {
  const terminal =
    item.status === "CONCLUIDO" ||
    item.status === "CANCELADO" ||
    item.status === "concluido" ||
    item.status === "realizada" ||
    item.status === "cancelada" ||
    item.status === "CONFIRMADO";
  if (terminal) return false;
  // Prazo e evento de dia inteiro são DIA CIVIL: atrasados só a partir do
  // dia seguinte em SP (não ao meio-dia do próprio dia). Com hora: instante.
  if (isDateOnlyAgendaItem(item)) return isPastDateOnly(item.date, now);
  return new Date(item.date).getTime() < now.getTime();
}

/** Prazo e evento de dia inteiro são DIA CIVIL (date-only); o resto
 * (audiência, agendamento, evento com hora) é INSTANTE. */
export function isDateOnlyAgendaItem(item: {
  kind: string;
  allDay?: boolean;
}): boolean {
  return item.kind === "prazo" || item.allDay === true;
}

/** Dia ("YYYY-MM-DD") em que o item cai na Agenda: o dia civil gravado
 * (date-only) ou o dia de São Paulo do instante — nunca o fuso do
 * navegador. "" se a data for inválida. */
export function agendaItemDayKey(item: {
  kind: string;
  date: string;
  allDay?: boolean;
}): string {
  if (isDateOnlyAgendaItem(item)) return dateOnlyKey(item.date) ?? "";
  const instant = new Date(item.date);
  return Number.isNaN(instant.getTime()) ? "" : saoPauloDateKey(instant);
}

export function countActiveFilters(f: AgendaFilterState): number {
  let n = 0;
  if (f.q.trim()) n++;
  if (f.from) n++;
  if (f.to) n++;
  if (f.category) n++;
  if (f.origin) n++;
  if (f.responsibleId !== "") n++;
  if (f.status) n++;
  if (f.priority) n++;
  if (f.clientId !== "") n++;
  if (f.processId !== "") n++;
  if (f.onlyMine) n++;
  if (f.onlyLate) n++;
  if (f.reminder) n++;
  return n;
}

export function matchesFilters(
  item: AgendaItem,
  f: AgendaFilterState,
  currentUserId: number | null,
  now = new Date(),
): boolean {
  if (f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    const haystack =
      `${item.title} ${"description" in item ? (item.description ?? "") : ""}`.toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  const itemDate = agendaDateKey(item.date);
  if (f.from && itemDate < f.from) return false;
  if (f.to && itemDate > f.to) return false;
  if (f.category && categoryOf(item) !== f.category) return false;
  if (f.origin && originOf(item) !== f.origin) return false;
  if (f.responsibleId !== "" && responsibleIdOf(item) !== f.responsibleId)
    return false;
  if (f.status && item.status !== f.status) return false;
  if (f.priority && priorityOf(item) !== f.priority) return false;
  if (f.clientId !== "" && clientIdOf(item) !== f.clientId) return false;
  if (f.processId !== "" && item.processId !== f.processId) return false;
  if (f.onlyMine && responsibleIdOf(item) !== currentUserId) return false;
  if (f.onlyLate && !isLateItem(item, now)) return false;
  if (f.reminder === "com" && !hasReminderOf(item)) return false;
  if (f.reminder === "sem" && hasReminderOf(item)) return false;
  return true;
}

/**
 * Mesma lógica que `matchesFilters`, mas para o Kanban: shape já é plano
 * (category/origin/priority/responsibleId direto no item), sem precisar dos
 * acessores por `kind`. Lembrete não se aplica ao card do Kanban aqui —
 * campo não é buscado nessa consulta (evita mais um join só pra isso).
 */
export function matchesKanbanFilters(
  item: KanbanCardItem,
  f: AgendaFilterState,
  currentUserId: number | null,
): boolean {
  if (
    f.q.trim() &&
    !item.title.toLowerCase().includes(f.q.trim().toLowerCase())
  )
    return false;
  const itemDate = agendaDateKey(item.date);
  if (f.from && itemDate < f.from) return false;
  if (f.to && itemDate > f.to) return false;
  if (f.category && item.category !== f.category) return false;
  if (f.origin && item.origin !== f.origin) return false;
  if (f.responsibleId !== "" && item.responsibleId !== f.responsibleId)
    return false;
  if (f.status && item.kanbanStatus !== f.status) return false;
  if (f.priority && item.priority !== f.priority) return false;
  if (f.clientId !== "" && item.clientId !== f.clientId) return false;
  if (f.processId !== "" && item.processId !== f.processId) return false;
  if (f.onlyMine && item.responsibleId !== currentUserId) return false;
  if (f.onlyLate && !item.isLate) return false;
  return true;
}
