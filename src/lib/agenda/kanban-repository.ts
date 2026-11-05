/**
 * Leitura e movimentação de cards do Kanban operacional. Reaproveita os
 * mesmos 4 modelos da Agenda (Deadline/Hearing/Booking/AgendaEvent), mas sem
 * os filtros de "só o que está em aberto e no futuro" usados em
 * `getAgenda()` — o Kanban precisa mostrar Concluído/Cancelado também.
 * Reunião nunca entra (ver `isKanbanEligibleCategory`).
 *
 * Usa um shape próprio (`KanbanCardItem`), não o `AgendaItem` de
 * `repository.ts`: lá, `status` guarda o status "legal" do item (ex.: prazo
 * vencido/próximo); aqui precisamos das 5 colunas do Kanban — são
 * significados diferentes, então ficam em tipos diferentes.
 */

import { prisma } from "@/lib/prisma";
import { isPastDateOnly } from "@/lib/datas";
import { processSel, agendaEventInclude } from "./repository-shared";
import {
  deadlineStatusToKanban,
  hearingStatusToKanban,
  bookingStatusToKanban,
  bookingUrgencyToPriority,
  kanbanStatusToDeadlineUpdate,
  kanbanStatusToHearingUpdate,
  kanbanStatusToBookingUpdate,
} from "./kanban-status";
import { updateAgendaEventStatus } from "./agenda-event-repository";
import {
  pushAndNotifyBooking,
  reconcileBooking,
  reconcileDeadline,
  reconcileHearing,
} from "./google-sync";
import type { AgendaStatus } from "./labels";

const TAKE = 300;

export interface KanbanCardItem {
  kind: "prazo" | "audiencia" | "agendamento" | "agenda_event";
  id: number;
  title: string;
  date: string; // ISO
  kanbanStatus: AgendaStatus;
  priority: string;
  category: string | null;
  origin: string;
  processId: number | null;
  processNumber: string | null;
  clientId: number | null;
  clientName: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  isLate: boolean;
}

export async function getKanbanItems(): Promise<KanbanCardItem[]> {
  const [deadlines, hearings, bookings, agendaEvents] = await Promise.all([
    prisma.deadline.findMany({
      orderBy: { dueDate: "asc" },
      take: TAKE,
      include: { process: processSel, responsible: { select: { name: true } } },
    }),
    prisma.hearing.findMany({
      orderBy: { date: "asc" },
      take: TAKE,
      include: { process: processSel, responsible: { select: { name: true } } },
    }),
    prisma.booking.findMany({ orderBy: { createdAt: "desc" }, take: TAKE }),
    prisma.agendaEvent.findMany({
      where: { category: { not: "REUNIAO" } },
      orderBy: { start: "asc" },
      take: TAKE,
      include: agendaEventInclude,
    }),
  ]);

  const now = new Date();

  const items: KanbanCardItem[] = [
    ...deadlines.map((d) => ({
      kind: "prazo" as const,
      id: d.id,
      title: d.title,
      date: d.dueDate.toISOString(),
      kanbanStatus: deadlineStatusToKanban(d.completedAt),
      priority: d.priority,
      category: "PRAZO",
      origin: "INTERNO",
      processId: d.processId,
      processNumber: d.process.processNumber,
      clientId: null,
      clientName: d.process.client?.name ?? null,
      responsibleId: d.responsibleId,
      responsibleName: d.responsible?.name ?? null,
      // Prazo é dia civil: atrasado só a partir do dia seguinte em SP.
      isLate: !d.completedAt && isPastDateOnly(d.dueDate, now),
    })),
    ...hearings.map((h) => ({
      kind: "audiencia" as const,
      id: h.id,
      title: h.type,
      date: h.date.toISOString(),
      kanbanStatus: hearingStatusToKanban(h.status),
      priority: h.priority,
      category: "AUDIENCIA",
      origin: "INTERNO",
      processId: h.processId,
      processNumber: h.process.processNumber,
      clientId: null,
      clientName: h.process.client?.name ?? null,
      responsibleId: h.responsibleId,
      responsibleName: h.responsible?.name ?? null,
      isLate: h.status === "agendada" && h.date.getTime() < now.getTime(),
    })),
    ...bookings.map((b) => ({
      kind: "agendamento" as const,
      id: b.id,
      title: b.clientName,
      date: `${b.preferredDate}T${/^\d{2}:\d{2}$/.test(b.preferredTime) ? b.preferredTime : "09:00"}:00-03:00`,
      kanbanStatus: bookingStatusToKanban(b.status),
      priority: bookingUrgencyToPriority(b.urgency),
      category: "AGENDAMENTO",
      origin: "INTERNO",
      processId: null,
      processNumber: null,
      clientId: null,
      clientName: b.clientName,
      responsibleId: null,
      responsibleName: b.lawyerName || null,
      isLate: false,
    })),
    ...agendaEvents.map((e) => ({
      kind: "agenda_event" as const,
      id: e.id,
      title: e.title,
      date: e.start.toISOString(),
      kanbanStatus: (e.status as AgendaStatus) ?? "A_FAZER",
      priority: e.priority,
      category: e.category,
      origin: e.origin,
      processId: e.processId,
      processNumber: e.process?.processNumber ?? null,
      clientId: e.clientId,
      clientName: e.client?.name ?? e.process?.client?.name ?? null,
      responsibleId: e.responsibleId,
      responsibleName: e.responsible?.name ?? null,
      // Dia inteiro é dia civil; evento com hora é instante.
      isLate:
        !["CONCLUIDO", "CANCELADO"].includes(e.status) &&
        (e.allDay
          ? isPastDateOnly(e.start, now)
          : e.start.getTime() < now.getTime()),
    })),
  ];

  return items;
}

export interface MoveResult {
  ok: boolean;
  error?: string;
}

/**
 * Espelha no Google a mudança feita pelo Kanban, igual às rotas de edição
 * (prazo concluído sai, audiência não-agendada sai, agendamento cancelado
 * sai). Antes o Kanban só mexia no banco: o evento ficava no Google e, como
 * o registro já não aparecia nas listas da Agenda, voltava duplicado como
 * evento "do Google". Best-effort: falha no Google nunca desfaz o movimento.
 */
async function mirrorToGoogle(fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.error("Kanban: status salvo, mas falha ao sincronizar:", err);
  }
}

/** Aplica o novo status do Kanban no modelo nativo do card. Rejeita (ok:false)
 * quando a coluna de destino não é representável nesse tipo de item. */
export async function moveKanbanItem(
  kind: KanbanCardItem["kind"],
  id: number,
  targetStatus: AgendaStatus,
): Promise<MoveResult> {
  switch (kind) {
    case "prazo": {
      const data = kanbanStatusToDeadlineUpdate(targetStatus);
      if (!data) {
        return {
          ok: false,
          error: "Prazos só têm as colunas 'A fazer' e 'Concluído'.",
        };
      }
      await prisma.deadline.update({ where: { id }, data });
      await mirrorToGoogle(() => reconcileDeadline(id));
      return { ok: true };
    }
    case "audiencia": {
      const data = kanbanStatusToHearingUpdate(targetStatus);
      if (!data) {
        return { ok: false, error: "Coluna não aplicável a audiências." };
      }
      await prisma.hearing.update({ where: { id }, data });
      await mirrorToGoogle(() => reconcileHearing(id));
      return { ok: true };
    }
    case "agendamento": {
      const data = kanbanStatusToBookingUpdate(targetStatus);
      if (!data) {
        return { ok: false, error: "Coluna não aplicável a agendamentos." };
      }
      const previous = await prisma.booking.findUnique({
        where: { id },
        select: { status: true },
      });
      await prisma.booking.update({ where: { id }, data });
      // Confirmou agora pelo Kanban: publica no Google E avisa o escritório,
      // igual à tela de agendamento (decisão de 05/11/2026).
      const becameConfirmed =
        previous?.status !== "CONFIRMADO" && data.status === "CONFIRMADO";
      await mirrorToGoogle(() =>
        becameConfirmed ? pushAndNotifyBooking(id) : reconcileBooking(id),
      );
      return { ok: true };
    }
    case "agenda_event": {
      await updateAgendaEventStatus(id, targetStatus);
      return { ok: true };
    }
    default:
      return { ok: false, error: "Tipo de item não suportado no Kanban." };
  }
}
