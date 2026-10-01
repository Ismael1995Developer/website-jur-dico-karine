/**
 * CRUD dos lembretes (Reminder) de um item da Agenda + varredura do cron.
 * Destinatários (responsável + participantes) são resolvidos no envio, nunca
 * guardados no lembrete — assim uma troca de responsável já vale para
 * lembretes futuros sem precisar recriá-los.
 */

import { prisma } from "@/lib/prisma";
import { getMailer, escapeHtml } from "@/lib/email/mailer";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import { agendaWhenLabel, reminderOffsetLabel } from "./labels";
import {
  computeScheduledFor,
  shouldSendReminder,
  TERMINAL_STATUSES,
} from "./reminder-logic";

export type ReminderParentType =
  | "deadline"
  | "hearing"
  | "booking"
  | "agendaEvent";

function parentWhere(type: ReminderParentType, id: number) {
  switch (type) {
    case "deadline":
      return { deadlineId: id };
    case "hearing":
      return { hearingId: id };
    case "booking":
      return { bookingId: id };
    case "agendaEvent":
      return { agendaEventId: id };
  }
}

/**
 * Recalcula os lembretes de um item a partir da lista de offsets escolhida no
 * formulário: remove os que saíram da seleção, cria os novos, reagenda os que
 * continuam (só se ainda não foram enviados — um lembrete já disparado não
 * "volta" sozinho por causa de uma edição).
 */
export async function syncReminders(
  parentType: ReminderParentType,
  parentId: number,
  start: Date,
  offsetMinutes: number[],
): Promise<void> {
  const where = parentWhere(parentType, parentId);
  const existing = await prisma.reminder.findMany({ where });
  const desired = new Set(offsetMinutes);

  const toRemove = existing.filter((r) => !desired.has(r.offsetMinutes));
  if (toRemove.length) {
    await prisma.reminder.deleteMany({
      where: { id: { in: toRemove.map((r) => r.id) } },
    });
  }

  for (const minutes of offsetMinutes) {
    const scheduledFor = computeScheduledFor(start, minutes);
    const current = existing.find((r) => r.offsetMinutes === minutes);
    if (current) {
      if (current.status !== "SENT") {
        await prisma.reminder.update({
          where: { id: current.id },
          data: { scheduledFor, status: "PENDING", error: null },
        });
      }
    } else {
      await prisma.reminder.create({
        data: { ...where, offsetMinutes: minutes, scheduledFor },
      });
    }
  }
}

/** Cancela os lembretes pendentes de um item (exclusão/cancelamento). */
export async function cancelReminders(
  parentType: ReminderParentType,
  parentId: number,
): Promise<void> {
  await prisma.reminder.updateMany({
    where: { ...parentWhere(parentType, parentId), status: "PENDING" },
    data: { status: "CANCELED" },
  });
}

interface ResolvedReminder {
  title: string;
  whenLabel: string;
  startAt: Date;
  status: string;
  terminalStatuses: readonly string[];
  recipients: { email: string; name: string }[];
  processNumber?: string | null;
}

const processSel = {
  select: { processNumber: true },
};

async function resolveReminder(
  r: Awaited<ReturnType<typeof loadDueReminders>>[number],
): Promise<ResolvedReminder | null> {
  if (r.deadlineId) {
    const d = await prisma.deadline.findUnique({
      where: { id: r.deadlineId },
      include: {
        process: processSel,
        responsible: { select: { email: true, name: true } },
      },
    });
    if (!d) return null;
    return {
      title: `Prazo: ${d.title}`,
      // Vencimento do prazo é date-only (dia civil).
      whenLabel: formatDateBR(d.dueDate),
      startAt: d.dueDate,
      status: d.completedAt ? "CONCLUIDO" : "PENDENTE",
      terminalStatuses: TERMINAL_STATUSES.deadline,
      recipients: d.responsible ? [d.responsible] : [],
      processNumber: d.process.processNumber,
    };
  }
  if (r.hearingId) {
    const h = await prisma.hearing.findUnique({
      where: { id: r.hearingId },
      include: {
        process: processSel,
        responsible: { select: { email: true, name: true } },
      },
    });
    if (!h) return null;
    return {
      title: `Audiência: ${h.type}`,
      // Instante: hora de São Paulo, nunca a do servidor (UTC em produção).
      whenLabel: formatDateTimeBR(h.date),
      startAt: h.date,
      status: h.status,
      terminalStatuses: TERMINAL_STATUSES.hearing,
      recipients: h.responsible ? [h.responsible] : [],
      processNumber: h.process.processNumber,
    };
  }
  if (r.bookingId) {
    const b = await prisma.booking.findUnique({ where: { id: r.bookingId } });
    if (!b) return null;
    const start = new Date(`${b.preferredDate}T${b.preferredTime}:00-03:00`);
    return {
      title: `Agendamento: ${b.clientName}`,
      // Dia civil escolhido ("YYYY-MM-DD") exibido como DD/MM/AAAA.
      whenLabel: `${formatDateBR(b.preferredDate)} às ${b.preferredTime}`,
      startAt: start,
      status: b.status,
      terminalStatuses: TERMINAL_STATUSES.booking,
      recipients: b.lawyerEmail
        ? [{ email: b.lawyerEmail, name: b.lawyerName }]
        : [],
    };
  }
  if (r.agendaEventId) {
    const e = await prisma.agendaEvent.findUnique({
      where: { id: r.agendaEventId },
      include: {
        responsible: { select: { email: true, name: true } },
        participants: { select: { email: true, name: true } },
      },
    });
    if (!e) return null;
    const recipients = [
      ...(e.responsible ? [e.responsible] : []),
      ...e.participants,
    ];
    return {
      title: e.title,
      whenLabel: agendaWhenLabel(e.start, e.allDay),
      startAt: e.start,
      status: e.status,
      terminalStatuses: TERMINAL_STATUSES.agendaEvent,
      recipients,
    };
  }
  return null;
}

async function sendReminderEmail(
  info: ResolvedReminder,
  offsetMinutes: number,
): Promise<boolean> {
  const mailer = getMailer();
  if (!mailer) return false;
  const to = Array.from(
    new Set(info.recipients.map((r) => r.email.trim().toLowerCase())),
  );
  if (to.length === 0) return false;

  const label = reminderOffsetLabel(offsetMinutes);
  try {
    await mailer.transporter.sendMail({
      from: mailer.from,
      to,
      subject: `⏰ Lembrete (${label}): ${info.title}`,
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;color:#333">
        <div style="max-width:600px;margin:0 auto;padding:20px">
          <div style="background:#8B0000;color:#fff;padding:16px 20px"><h2 style="margin:0">⏰ Lembrete</h2></div>
          <div style="background:#f9f9f9;padding:20px;margin-top:16px">
            <p><strong>${escapeHtml(info.title)}</strong></p>
            <p>Quando: ${escapeHtml(info.whenLabel)}</p>
            ${info.processNumber ? `<p>Processo: ${escapeHtml(info.processNumber)}</p>` : ""}
            <p style="margin-top:16px;font-size:13px;color:#666">${escapeHtml(label)}.</p>
          </div>
        </div></body></html>`,
      text: `Lembrete (${label}): ${info.title}\nQuando: ${info.whenLabel}${info.processNumber ? `\nProcesso: ${info.processNumber}` : ""}`,
    });
    return true;
  } catch {
    return false;
  }
}

const MAX_PER_RUN = 200;
const MAX_ATTEMPTS = 3;

function loadDueReminders() {
  return prisma.reminder.findMany({
    where: { status: "PENDING", scheduledFor: { lte: new Date() } },
    orderBy: { scheduledFor: "asc" },
    take: MAX_PER_RUN,
  });
}

/** Varre lembretes vencidos e dispara e-mail (idempotente: já marca SENT antes
 * de seguir para o próximo, então rodar duas vezes seguidas não duplica). */
export async function sweepDueReminders(): Promise<{
  sent: number;
  failed: number;
  skipped: number;
}> {
  const due = await loadDueReminders();
  const now = new Date();
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const r of due) {
    const info = await resolveReminder(r);
    if (
      !info ||
      !shouldSendReminder(
        {
          status: info.status,
          startAt: info.startAt,
          terminalStatuses: info.terminalStatuses,
        },
        now,
      )
    ) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { status: "CANCELED" },
      });
      skipped++;
      continue;
    }

    if (info.recipients.length === 0) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: { status: "CANCELED", error: "Sem destinatário com e-mail." },
      });
      skipped++;
      continue;
    }

    const ok = await sendReminderEmail(info, r.offsetMinutes);
    if (ok) {
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          attempts: { increment: 1 },
        },
      });
      sent++;
    } else {
      const attempts = r.attempts + 1;
      await prisma.reminder.update({
        where: { id: r.id },
        data: {
          attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          error:
            "Falha ao enviar e-mail (SMTP não configurado ou indisponível).",
        },
      });
      failed++;
    }
  }

  return { sent, failed, skipped };
}
