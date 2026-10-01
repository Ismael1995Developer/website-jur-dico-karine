/**
 * Rótulos (PT-BR) e classes de cor para categoria/status/origem da Agenda.
 * Prioridade reaproveita `PRIORITY_LABELS`/`PRIORITY_CLASS` de processos.
 */

import { formatDateBR, formatDateTimeBR } from "@/lib/datas";

export const AGENDA_CATEGORIES = [
  "PRAZO",
  "AUDIENCIA",
  "AGENDAMENTO",
  "PERICIA",
  "REUNIAO",
  "TAREFA",
  "OUTRO",
] as const;
export type AgendaCategory = (typeof AGENDA_CATEGORIES)[number];

export const AGENDA_CATEGORY_LABELS: Record<AgendaCategory, string> = {
  PRAZO: "Prazo",
  AUDIENCIA: "Audiência",
  AGENDAMENTO: "Agendamento",
  PERICIA: "Perícia",
  REUNIAO: "Reunião",
  TAREFA: "Tarefa",
  OUTRO: "Outro",
};

export const AGENDA_CATEGORY_CLASS: Record<AgendaCategory, string> = {
  PRAZO: "bg-amber-100 text-amber-700",
  AUDIENCIA: "bg-purple-100 text-purple-700",
  AGENDAMENTO: "bg-emerald-100 text-emerald-700",
  PERICIA: "bg-teal-100 text-teal-700",
  REUNIAO: "bg-indigo-100 text-indigo-700",
  TAREFA: "bg-cyan-100 text-cyan-700",
  OUTRO: "bg-gray-100 text-gray-600",
};

/** Pontinho de prioridade nos cards do Kanban (mesma escala de Process.priority). */
export const PRIORITY_DOT_CLASS: Record<string, string> = {
  baixa: "bg-gray-300",
  normal: "bg-blue-400",
  alta: "bg-amber-500",
  urgente: "bg-red-500",
};

export const AGENDA_ORIGINS = ["INTERNO", "GOOGLE"] as const;
export type AgendaOrigin = (typeof AGENDA_ORIGINS)[number];

export const AGENDA_ORIGIN_LABELS: Record<AgendaOrigin, string> = {
  INTERNO: "Interno",
  GOOGLE: "Google",
};

export const AGENDA_STATUSES = [
  "A_FAZER",
  "EM_ANDAMENTO",
  "AGUARDANDO",
  "CONCLUIDO",
  "CANCELADO",
] as const;
export type AgendaStatus = (typeof AGENDA_STATUSES)[number];

export const AGENDA_STATUS_LABELS: Record<AgendaStatus, string> = {
  A_FAZER: "A fazer",
  EM_ANDAMENTO: "Em andamento",
  AGUARDANDO: "Aguardando",
  CONCLUIDO: "Concluído",
  CANCELADO: "Cancelado",
};

export const AGENDA_STATUS_CLASS: Record<AgendaStatus, string> = {
  A_FAZER: "bg-gray-100 text-gray-700",
  EM_ANDAMENTO: "bg-blue-100 text-blue-700",
  AGUARDANDO: "bg-amber-100 text-amber-700",
  CONCLUIDO: "bg-emerald-100 text-emerald-700",
  CANCELADO: "bg-red-100 text-red-700",
};

/** Categorias oferecidas no modal de evento avulso. Agendamento fica de fora
 * (é sempre um Booking do site — fluxo próprio, ver `kanban-status.ts`); as
 * demais podem ser criadas aqui como evento avulso, mesmo quando também
 * existem como Prazo/Audiência "de verdade" vinculados a um processo. */
export const STANDALONE_EVENT_CATEGORIES = [
  "REUNIAO",
  "AUDIENCIA",
  "PERICIA",
  "PRAZO",
  "TAREFA",
  "OUTRO",
] as const satisfies readonly AgendaCategory[];

/** Presets de lembrete oferecidos no formulário (minutos antes do início). */
export const REMINDER_OFFSET_PRESETS = [5, 15, 30, 60, 1440] as const;

export const REMINDER_OFFSET_LABELS: Record<number, string> = {
  5: "5 minutos antes",
  15: "15 minutos antes",
  30: "30 minutos antes",
  60: "1 hora antes",
  1440: "1 dia antes",
};

export function reminderOffsetLabel(minutes: number): string {
  if (REMINDER_OFFSET_LABELS[minutes]) return REMINDER_OFFSET_LABELS[minutes];
  if (minutes % 1440 === 0) return `${minutes / 1440} dia(s) antes`;
  if (minutes % 60 === 0) return `${minutes / 60} hora(s) antes`;
  return `${minutes} minuto(s) antes`;
}

/** "Quando" de avisos e lembretes por e-mail: dia inteiro → "30/09/2026";
 * com hora → "30/09/2026 14:30" em São Paulo. Montado no SERVIDOR (UTC em
 * produção) — `toLocaleString` sem fuso mandava a hora +3h. */
export function agendaWhenLabel(start: Date, allDay: boolean): string {
  return allDay ? formatDateBR(start) : formatDateTimeBR(start);
}
