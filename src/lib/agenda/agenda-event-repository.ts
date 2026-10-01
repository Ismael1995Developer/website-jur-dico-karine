/**
 * CRUD de eventos avulsos da Agenda (Reunião/Perícia/Outro). Diferente do
 * fluxo antigo (que só criava direto no Google, sem persistir), o registro
 * local é sempre a fonte de verdade — o push ao Google é best-effort e nunca
 * impede salvar/editar/excluir localmente.
 */

import { prisma } from "@/lib/prisma";
import {
  upsertCalendarEvent,
  createStandaloneEvent,
  deleteCalendarEvent,
  getGoogleStatus,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import { notifyAgendaEvent, type AgendaEventNotice } from "./notify";
import {
  AGENDA_CATEGORY_LABELS,
  agendaWhenLabel,
  type AgendaCategory,
} from "./labels";
import { syncReminders, cancelReminders } from "./reminder-repository";
import type {
  CreateAgendaEventInput,
  UpdateAgendaEventInput,
} from "./agenda-event-validation";

const NOTICE_KIND: Record<string, AgendaEventNotice["kind"]> = {
  REUNIAO: "reuniao",
  PERICIA: "pericia",
  OUTRO: "outro",
};

const responsibleSelect = {
  select: { id: true, name: true, email: true, avatar: true },
} as const;

function combineDateTime(dateYmd: string, timeHm: string): Date {
  return new Date(`${dateYmd}T${timeHm}:00-03:00`);
}

function buildStartEnd(input: {
  date: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
}): { start: Date; end: Date | null } {
  const start = input.allDay
    ? combineDateTime(input.date, "12:00")
    : combineDateTime(input.date, input.startTime!);
  const end = input.allDay
    ? null
    : input.endTime
      ? combineDateTime(input.date, input.endTime)
      : new Date(start.getTime() + 3600_000);
  return { start, end };
}

function summaryFor(category: string, title: string): string {
  const label = AGENDA_CATEGORY_LABELS[category as AgendaCategory] ?? category;
  return `[${label}] ${title}`;
}

/** Cria/atualiza o evento no Google de forma best-effort. Nunca lança. */
async function pushToGoogle(
  calendarInput: CalendarEventInput,
  existingEventId: string | null,
  wantMeet: boolean,
): Promise<{
  googleEventId: string | null;
  googleCalendarId: string | null;
  meetLink: string | null;
  syncStatus: string;
  syncError: string | null;
}> {
  try {
    let googleEventId: string | null = null;
    let meetLink: string | null = null;

    if (!existingEventId && wantMeet) {
      const result = await createStandaloneEvent(calendarInput);
      if (result) {
        googleEventId = result.id;
        meetLink = result.meetLink;
      }
    } else {
      googleEventId = await upsertCalendarEvent(calendarInput, existingEventId);
    }

    if (!googleEventId) {
      return {
        googleEventId: existingEventId,
        googleCalendarId: null,
        meetLink: null,
        syncStatus: "ERRO",
        syncError: "Google Agenda não conectado ou falha ao sincronizar.",
      };
    }

    const status = await getGoogleStatus();
    return {
      googleEventId,
      googleCalendarId: status.calendarId,
      meetLink,
      syncStatus: "OK",
      syncError: null,
    };
  } catch (err) {
    return {
      googleEventId: existingEventId,
      googleCalendarId: null,
      meetLink: null,
      syncStatus: "ERRO",
      syncError: err instanceof Error ? err.message : "Falha ao sincronizar.",
    };
  }
}

export async function createAgendaEvent(
  input: CreateAgendaEventInput,
  createdById: number,
) {
  const { start, end } = buildStartEnd(input);
  const online = input.modality === "online";
  const responsibleId = input.responsibleId ?? createdById;

  const created = await prisma.agendaEvent.create({
    data: {
      title: input.title,
      description: input.description || null,
      start,
      end,
      allDay: input.allDay,
      category: input.category,
      categorySource: "MANUAL",
      origin: "INTERNO",
      priority: input.priority,
      responsibleId,
      clientId: input.clientId ?? null,
      processId: input.processId ?? null,
      location: online ? "Online" : input.location || null,
      modality: input.modality,
      notes: input.notes || null,
      createdById,
      participants: input.participantIds.length
        ? { connect: input.participantIds.map((id) => ({ id })) }
        : undefined,
    },
    include: { responsible: responsibleSelect },
  });

  const calendarInput: CalendarEventInput = {
    summary: summaryFor(input.category, input.title),
    description: input.description || undefined,
    location: online ? "Online" : input.location || undefined,
    start,
    end,
    allDay: input.allDay,
    createMeet: online && input.createMeet,
  };
  const sync = await pushToGoogle(
    calendarInput,
    null,
    online && input.createMeet,
  );

  const updated = await prisma.agendaEvent.update({
    where: { id: created.id },
    data: {
      googleEventId: sync.googleEventId,
      googleCalendarId: sync.googleCalendarId,
      lastSyncedAt: new Date(),
      syncStatus: sync.syncStatus,
      syncError: sync.syncError,
    },
    include: { responsible: responsibleSelect },
  });

  await notifyAgendaEvent({
    kind: NOTICE_KIND[input.category] ?? "outro",
    title: input.title,
    whenLabel: agendaWhenLabel(start, input.allDay),
    clientName: null,
    location: updated.location,
    extraTo: [updated.responsible?.email],
    googleSynced: sync.syncStatus === "OK",
  });

  await syncReminders("agendaEvent", created.id, start, input.reminderOffsets);

  return { ...updated, meetLink: sync.meetLink };
}

export async function updateAgendaEvent(
  id: number,
  input: UpdateAgendaEventInput,
) {
  const existing = await prisma.agendaEvent.findUnique({ where: { id } });
  if (!existing) return null;

  const { start, end } = buildStartEnd(input);
  const online = input.modality === "online";

  await prisma.agendaEvent.update({
    where: { id },
    data: {
      title: input.title,
      description: input.description || null,
      start,
      end,
      allDay: input.allDay,
      category: input.category,
      // Qualquer edição explícita passa a "travar" a categoria: um resync de
      // evento do Google nunca mais sobrescreve o que foi confirmado aqui.
      categorySource: "MANUAL",
      status: input.status,
      priority: input.priority,
      responsibleId: input.responsibleId ?? null,
      clientId: input.clientId ?? null,
      processId: input.processId ?? null,
      location: online ? "Online" : input.location || null,
      modality: input.modality,
      notes: input.notes || null,
      participants: { set: input.participantIds.map((pid) => ({ id: pid })) },
    },
  });

  const calendarInput: CalendarEventInput = {
    summary: summaryFor(input.category, input.title),
    description: input.description || undefined,
    location: online ? "Online" : input.location || undefined,
    start,
    end,
    allDay: input.allDay,
  };
  const sync = await pushToGoogle(calendarInput, existing.googleEventId, false);

  const result = await prisma.agendaEvent.update({
    where: { id },
    data: {
      googleEventId: sync.googleEventId,
      googleCalendarId: sync.googleCalendarId ?? existing.googleCalendarId,
      lastSyncedAt: new Date(),
      syncStatus: sync.syncStatus,
      syncError: sync.syncError,
    },
    include: { responsible: responsibleSelect },
  });

  if (input.status === "CONCLUIDO" || input.status === "CANCELADO") {
    await cancelReminders("agendaEvent", id);
  } else {
    await syncReminders("agendaEvent", id, start, input.reminderOffsets);
  }

  return result;
}

/** Usada pelo Kanban (Fase 8) — move só o status, sem reenviar o formulário. */
export async function updateAgendaEventStatus(id: number, status: string) {
  const updated = await prisma.agendaEvent.update({
    where: { id },
    data: { status },
  });
  if (status === "CONCLUIDO" || status === "CANCELADO") {
    await cancelReminders("agendaEvent", id);
  }
  return updated;
}

export async function deleteAgendaEvent(id: number): Promise<boolean> {
  const existing = await prisma.agendaEvent.findUnique({
    where: { id },
    select: { googleEventId: true },
  });
  if (!existing) return false;
  if (existing.googleEventId) {
    await deleteCalendarEvent(existing.googleEventId).catch(() => false);
  }
  await cancelReminders("agendaEvent", id);
  await prisma.agendaEvent.delete({ where: { id } });
  return true;
}
