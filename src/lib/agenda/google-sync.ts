/**
 * Orquestra a sincronização dos compromissos do escritório com o Google Agenda,
 * de forma idempotente: cada registro guarda o `googleEventId`, então re-sincs
 * ATUALIZAM o evento em vez de duplicar.
 *
 * Uso restrito ao servidor. As funções de push são best-effort quando o Google
 * não está conectado (retornam null e não alteram o banco). As `pushAndNotify*`
 * também disparam o e-mail interno ao escritório.
 */

import { prisma } from "@/lib/prisma";
import {
  upsertCalendarEvent,
  deleteCalendarEvent,
  getGoogleStatus,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import {
  formatDateBR,
  formatDateTimeBR,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { startOfToday } from "@/lib/dashboard/date";
import { notifyAgendaEvent } from "./notify";
import {
  removeCancelledAgendaEventFromGoogle,
  resyncAgendaEventToGoogle,
} from "./agenda-event-repository";

const processSel = {
  select: { processNumber: true, client: { select: { name: true } } },
};

/** Combina "YYYY-MM-DD" + "HH:MM" num Date no fuso do Brasil (-03:00). */
function combineDateTime(dateYmd: string, timeHm: string): Date {
  const t = /^\d{2}:\d{2}$/.test(timeHm) ? timeHm : "09:00";
  return new Date(`${dateYmd}T${t}:00-03:00`);
}

/** Registra o resultado da sincronização: vínculo do evento + status/erro/hora. */
async function persist(
  model: "deadline" | "hearing" | "booking",
  id: number,
  eventId: string | null,
): Promise<void> {
  const status = await getGoogleStatus();
  const data = eventId
    ? {
        googleEventId: eventId,
        googleCalendarId: status.calendarId,
        lastSyncedAt: new Date(),
        syncStatus: "OK",
        syncError: null,
      }
    : {
        lastSyncedAt: new Date(),
        syncStatus: "ERRO",
        syncError: syncFailureMessage(status),
      };
  if (model === "deadline") {
    await prisma.deadline.update({ where: { id }, data });
  } else if (model === "hearing") {
    await prisma.hearing.update({ where: { id }, data });
  } else {
    await prisma.booking.update({ where: { id }, data });
  }
}

/** Motivo legível de uma falha de push (antes era sempre a mesma frase). */
export function syncFailureMessage(status: {
  connected: boolean;
  lastSyncError: string | null;
}): string {
  if (!status.connected) return "Google Agenda não conectado.";
  return (
    status.lastSyncError ||
    "O Google recusou a sincronização. Tente de novo em instantes."
  );
}

/** Desfaz o vínculo depois de apagar o evento no Google — sem isso, reabrir
 * o prazo/reagendar a audiência fazia PATCH num evento já apagado. */
async function unlink(
  model: "deadline" | "hearing" | "booking",
  id: number,
): Promise<void> {
  const data = {
    googleEventId: null,
    googleCalendarId: null,
    lastSyncedAt: new Date(),
    syncStatus: null,
    syncError: null,
  };
  if (model === "deadline") {
    await prisma.deadline.update({ where: { id }, data });
  } else if (model === "hearing") {
    await prisma.hearing.update({ where: { id }, data });
  } else {
    await prisma.booking.update({ where: { id }, data });
  }
}

/* -------------------------- Construtores de evento ------------------------- */

type DeadlineWithProcess = {
  title: string;
  description: string | null;
  dueDate: Date;
  endDate: Date | null;
  allDay: boolean;
  googleEventId: string | null;
  process: { processNumber: string | null; client: { name: string } | null };
};
type HearingWithProcess = {
  type: string;
  notes: string | null;
  location: string | null;
  court: string | null;
  date: Date;
  endDate: Date | null;
  allDay: boolean;
  googleEventId: string | null;
  process: { processNumber: string | null; client: { name: string } | null };
};
type BookingRow = {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  area: string | null;
  caseDescription: string | null;
  consultationType: string;
  preferredDate: string;
  preferredTime: string;
  googleEventId: string | null;
};

function deadlineEvent(d: DeadlineWithProcess): CalendarEventInput {
  return {
    summary: `[Prazo] ${d.title} — ${d.process.processNumber ?? "aguardando protocolo"}`,
    description: d.description ?? undefined,
    start: d.dueDate,
    end: d.endDate ?? undefined,
    allDay: d.allDay,
  };
}
function hearingEvent(h: HearingWithProcess): CalendarEventInput {
  return {
    summary: `[Audiência] ${h.type} — ${h.process.processNumber ?? "aguardando protocolo"}`,
    description: h.notes ?? undefined,
    location: h.location ?? h.court ?? undefined,
    start: h.date,
    end: h.endDate ?? undefined,
    allDay: h.allDay,
  };
}
function bookingEvent(b: BookingRow): CalendarEventInput {
  const tipo = b.consultationType === "online" ? "Online" : "Presencial";
  return {
    summary: `[Consulta] ${b.clientName}`,
    description:
      `${b.area ? `Área: ${b.area}\n` : ""}` +
      `Tipo: ${tipo}\n` +
      `Contato: ${b.clientPhone} · ${b.clientEmail}` +
      `${b.caseDescription ? `\n\n${b.caseDescription}` : ""}`,
    location: b.consultationType === "online" ? "Online" : undefined,
    start: combineDateTime(b.preferredDate, b.preferredTime),
    allDay: false,
  };
}

/* ------------------------------- Prazos ------------------------------ */

export async function syncDeadline(id: number): Promise<string | null> {
  const d = await prisma.deadline.findUnique({
    where: { id },
    include: { process: processSel },
  });
  if (!d) return null;
  const eventId = await upsertCalendarEvent(
    deadlineEvent(d),
    d.googleEventId,
    d.googleCalendarId,
  );
  await persist("deadline", id, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao criar um prazo. */
export async function pushAndNotifyDeadline(id: number): Promise<void> {
  const d = await prisma.deadline.findUnique({
    where: { id },
    include: { process: processSel },
  });
  if (!d) return;
  const eventId = await upsertCalendarEvent(
    deadlineEvent(d),
    d.googleEventId,
    d.googleCalendarId,
  );
  await persist("deadline", id, eventId);
  await notifyAgendaEvent({
    kind: "prazo",
    title: d.title,
    whenLabel: formatDateBR(d.dueDate),
    processNumber: d.process.processNumber,
    clientName: d.process.client?.name ?? null,
    googleSynced: Boolean(eventId),
  });
}

export async function removeDeadlineEvent(id: number): Promise<void> {
  const d = await prisma.deadline.findUnique({
    where: { id },
    select: { googleEventId: true, googleCalendarId: true },
  });
  if (!d?.googleEventId) return;
  if (await deleteCalendarEvent(d.googleEventId, d.googleCalendarId)) {
    await unlink("deadline", id);
  }
}

/** Espelha o estado atual do prazo: concluído sai do Google, aberto entra. */
export async function reconcileDeadline(id: number): Promise<void> {
  const d = await prisma.deadline.findUnique({
    where: { id },
    select: { completedAt: true },
  });
  if (!d) return;
  if (d.completedAt) await removeDeadlineEvent(id);
  else await syncDeadline(id);
}

/* ----------------------------- Audiências ---------------------------- */

export async function syncHearing(id: number): Promise<string | null> {
  const h = await prisma.hearing.findUnique({
    where: { id },
    include: { process: processSel },
  });
  if (!h) return null;
  const eventId = await upsertCalendarEvent(
    hearingEvent(h),
    h.googleEventId,
    h.googleCalendarId,
  );
  await persist("hearing", id, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao criar uma audiência. */
export async function pushAndNotifyHearing(id: number): Promise<void> {
  const h = await prisma.hearing.findUnique({
    where: { id },
    include: {
      process: processSel,
      responsible: { select: { email: true } },
    },
  });
  if (!h) return;
  const eventId = await upsertCalendarEvent(
    hearingEvent(h),
    h.googleEventId,
    h.googleCalendarId,
  );
  await persist("hearing", id, eventId);
  await notifyAgendaEvent({
    kind: "audiencia",
    title: h.type,
    whenLabel: formatDateTimeBR(h.date),
    processNumber: h.process.processNumber,
    clientName: h.process.client?.name ?? null,
    location: h.location ?? h.court ?? null,
    extraTo: [h.responsible?.email],
    googleSynced: Boolean(eventId),
  });
}

export async function removeHearingEvent(id: number): Promise<void> {
  const h = await prisma.hearing.findUnique({
    where: { id },
    select: { googleEventId: true, googleCalendarId: true },
  });
  if (!h?.googleEventId) return;
  if (await deleteCalendarEvent(h.googleEventId, h.googleCalendarId)) {
    await unlink("hearing", id);
  }
}

/** Só audiência "agendada" fica no Google; as demais saem. */
export async function reconcileHearing(id: number): Promise<void> {
  const h = await prisma.hearing.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!h) return;
  if (h.status === "agendada") await syncHearing(id);
  else await removeHearingEvent(id);
}

/* --------------------------- Agendamentos ---------------------------- */

export async function syncBooking(id: number): Promise<string | null> {
  const b = await prisma.booking.findUnique({ where: { id } });
  if (!b) return null;
  const eventId = await upsertCalendarEvent(
    bookingEvent(b),
    b.googleEventId,
    b.googleCalendarId,
  );
  await persist("booking", id, eventId);
  return eventId;
}

/** Cria/atualiza o evento e avisa o escritório. Usado ao CONFIRMAR um agendamento. */
export async function pushAndNotifyBooking(id: number): Promise<void> {
  const b = await prisma.booking.findUnique({ where: { id } });
  if (!b) return;
  const eventId = await upsertCalendarEvent(
    bookingEvent(b),
    b.googleEventId,
    b.googleCalendarId,
  );
  await persist("booking", id, eventId);
  await notifyAgendaEvent({
    kind: "agendamento",
    title: b.clientName,
    // Dia civil já escolhido pelo cliente ("YYYY-MM-DD") — formatar o
    // instante em UTC trocava o dia de consultas marcadas após 21:00.
    whenLabel: `${formatDateBR(b.preferredDate)} às ${b.preferredTime}`,
    clientName: b.clientName,
    location: b.consultationType === "online" ? "Online" : "Presencial",
    googleSynced: Boolean(eventId),
  });
}

export async function removeBookingEvent(id: number): Promise<void> {
  const b = await prisma.booking.findUnique({
    where: { id },
    select: { googleEventId: true, googleCalendarId: true },
  });
  if (!b?.googleEventId) return;
  if (await deleteCalendarEvent(b.googleEventId, b.googleCalendarId)) {
    await unlink("booking", id);
  }
}

/** Mesma regra da rota de agendamentos: confirmado é publicado/atualizado,
 * cancelado sai do Google; os demais (concluído etc.) ficam como estão. */
export async function reconcileBooking(id: number): Promise<void> {
  const b = await prisma.booking.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!b) return;
  if (b.status === "CONFIRMADO") await syncBooking(id);
  else if (b.status === "CANCELADO") await removeBookingEvent(id);
}

/* ------------------------------ Batch -------------------------------- */

/**
 * Sincroniza tudo que está em aberto (prazos não concluídos, audiências
 * agendadas, agendamentos confirmados e eventos avulsos do escritório) a
 * partir de hoje. Idempotente. Retorna a contagem.
 */
export async function syncAllToGoogle(): Promise<{
  created: number;
  updated: number;
  failed: number;
}> {
  // "Hoje" do escritório (São Paulo). `setHours(0)` usava o fuso do
  // servidor (UTC no container) e o recorte começava às 21h do dia anterior.
  const todayKey = saoPauloDateKey();
  // Prazo é date-only (convenções em src/lib/datas.ts); audiência e evento
  // avulso são instantes — começo do dia em São Paulo.
  const todayDateOnly = startOfDateOnlyDay(todayKey);
  const today = startOfToday();

  const [deadlines, hearings, bookings, agendaEvents, cancelledPending] =
    await Promise.all([
      prisma.deadline.findMany({
        where: { completedAt: null, dueDate: { gte: todayDateOnly } },
        select: { id: true, googleEventId: true },
        orderBy: { dueDate: "asc" },
        take: 250,
      }),
      prisma.hearing.findMany({
        where: { status: "agendada", date: { gte: today } },
        select: { id: true, googleEventId: true },
        orderBy: { date: "asc" },
        take: 250,
      }),
      // Antes sem recorte de data nem ordem: re-sincronizava consultas antigas
      // e, passando de 250, podia deixar as FUTURAS de fora.
      prisma.booking.findMany({
        where: { status: "CONFIRMADO", preferredDate: { gte: todayKey } },
        select: { id: true, googleEventId: true },
        orderBy: { preferredDate: "asc" },
        take: 250,
      }),
      // Eventos avulsos (Reunião/Perícia/Outro) que falharam ao publicar
      // nunca eram re-tentados pelo "Sincronizar agora".
      prisma.agendaEvent.findMany({
        where: {
          origin: "INTERNO",
          status: { notIn: ["CONCLUIDO", "CANCELADO"] },
          start: { gte: today },
        },
        select: { id: true, googleEventId: true },
        orderBy: { start: "asc" },
        take: 250,
      }),
      // Cancelados cuja remoção do Google falhou (Google fora do ar etc.).
      prisma.agendaEvent.findMany({
        where: {
          status: "CANCELADO",
          googleEventId: { not: null },
          syncStatus: "ERRO",
        },
        select: { id: true },
        take: 250,
      }),
    ]);

  let created = 0;
  let updated = 0;
  let failed = 0;

  const run = async (
    rows: { id: number; googleEventId: string | null }[],
    fn: (id: number) => Promise<string | null>,
  ) => {
    for (const row of rows) {
      const had = Boolean(row.googleEventId);
      const eventId = await fn(row.id);
      if (!eventId) failed++;
      else if (had) updated++;
      else created++;
    }
  };

  await run(deadlines, syncDeadline);
  await run(hearings, syncHearing);
  await run(bookings, syncBooking);
  await run(agendaEvents, (id) => resyncAgendaEventToGoogle(id));
  for (const { id } of cancelledPending) {
    if (!(await removeCancelledAgendaEventFromGoogle(id))) failed++;
  }

  return { created, updated, failed };
}
