/**
 * Espelha no Google Agenda os agendamentos do site, de forma idempotente:
 * cada agendamento guarda o `googleEventId`, então uma nova sincronização
 * ATUALIZA o evento em vez de duplicar.
 *
 * Uso restrito ao servidor. Sem o Google conectado, as funções não falham:
 * registram o motivo no agendamento e seguem.
 */

import { prisma } from "@/lib/prisma";
import {
  upsertCalendarEvent,
  deleteCalendarEvent,
  getGoogleStatus,
  type CalendarEventInput,
} from "@/lib/integracoes/google";
import { formatDateBR, saoPauloDateKey } from "@/lib/datas";
import { notifyAgendaEvent } from "./notify";

/** Combina "YYYY-MM-DD" + "HH:MM" num Date no fuso do Brasil (-03:00). */
function combineDateTime(dateYmd: string, timeHm: string): Date {
  const t = /^\d{2}:\d{2}$/.test(timeHm) ? timeHm : "09:00";
  return new Date(`${dateYmd}T${t}:00-03:00`);
}

/** Motivo legível de uma falha de sincronização. */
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

/** Registra o resultado: vínculo do evento + status/erro/hora. */
async function persist(id: number, eventId: string | null): Promise<void> {
  const status = await getGoogleStatus();
  await prisma.booking.update({
    where: { id },
    data: eventId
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
        },
  });
}

/** Desfaz o vínculo depois de apagar o evento no Google, para um novo
 * agendamento não tentar atualizar um evento que já não existe. */
async function unlink(id: number): Promise<void> {
  await prisma.booking.update({
    where: { id },
    data: {
      googleEventId: null,
      googleCalendarId: null,
      lastSyncedAt: new Date(),
      syncStatus: null,
      syncError: null,
    },
  });
}

type BookingRow = {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  area: string | null;
  caseDescription: string | null;
  consultationType: string;
  preferredDate: string;
  preferredTime: string;
};

export function bookingEvent(b: BookingRow): CalendarEventInput {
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

export async function syncBooking(id: number): Promise<string | null> {
  const b = await prisma.booking.findUnique({ where: { id } });
  if (!b) return null;
  const eventId = await upsertCalendarEvent(
    bookingEvent(b),
    b.googleEventId,
    b.googleCalendarId,
  );
  await persist(id, eventId);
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
  await persist(id, eventId);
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
    await unlink(id);
  }
}

/**
 * Sincroniza os agendamentos confirmados de hoje em diante. Idempotente.
 * Usado pelo botão "Sincronizar agora" dos Ajustes.
 */
export async function syncBookingsToGoogle(): Promise<{
  created: number;
  updated: number;
  failed: number;
}> {
  const bookings = await prisma.booking.findMany({
    where: { status: "CONFIRMADO", preferredDate: { gte: saoPauloDateKey() } },
    select: { id: true, googleEventId: true },
    orderBy: { preferredDate: "asc" },
    take: 250,
  });
  let created = 0;
  let updated = 0;
  let failed = 0;
  for (const row of bookings) {
    const eventId = await syncBooking(row.id);
    if (!eventId) failed++;
    else if (row.googleEventId) updated++;
    else created++;
  }
  return { created, updated, failed };
}
