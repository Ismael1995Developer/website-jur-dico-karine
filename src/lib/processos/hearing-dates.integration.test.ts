/**
 * F1a — audiência de ponta a ponta contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável; sem a variável a suíte é pulada), com TZ=UTC como em
 * produção: formulário (`datetime-local`, hora de SP) → gravação → leitura →
 * aviso ao escritório → e-mail do lembrete. Antes os erros se anulavam no
 * e-mail (gravava 14:30Z e formatava em UTC) e a tela mostrava 11:30.
 *
 * Google Agenda, aviso interno e SMTP são dublês (nada sai da máquina).
 * Tudo num tenant próprio, apagado no fim.
 */
import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.WORKFLOW_DB_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

const sendMail = vi.hoisted(() => vi.fn(async () => ({})));
const notifyAgendaEvent = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/lib/email/mailer", () => ({
  getMailer: () => ({ from: "teste@local", transporter: { sendMail } }),
  escapeHtml: (text: string) => text,
}));
vi.mock("@/lib/agenda/notify", () => ({ notifyAgendaEvent }));
vi.mock("@/lib/integracoes/google", () => ({
  upsertCalendarEvent: vi.fn(async () => null),
  deleteCalendarEvent: vi.fn(async () => undefined),
  getGoogleStatus: vi.fn(async () => ({ calendarId: null })),
}));

import { prisma } from "@/lib/prisma";
import {
  formatDateTimeBR,
  saoPauloDateTimeToInstant,
  toDateOnlyInstant,
} from "@/lib/datas";
import {
  pushAndNotifyBooking,
  pushAndNotifyDeadline,
  pushAndNotifyHearing,
} from "@/lib/agenda/google-sync";
import { sweepDueReminders } from "@/lib/agenda/reminder-repository";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  addHearing,
  getProcessDetail,
  updateHearing,
} from "./process-repository";
import { createHearingSchema, updateHearingSchema } from "./validation";

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

/** Texto de cada e-mail de lembrete enviado nesta varredura. */
const sentTexts = () =>
  sendMail.mock.calls.map(
    (call) => (call as unknown as [{ text: string; html: string }])[0],
  );

describe.skipIf(!isLocalDb)(
  "F1a — audiência de ponta a ponta (PostgreSQL, servidor em UTC)",
  DB_TEST_OPTIONS,
  () => {
    let tenantId = "";
    let processId = 0;
    let responsibleId = 0;
    let hearingId = 0;
    const createdUserIds: number[] = [];
    const createdBookingIds: number[] = [];

    beforeAll(async () => {
      const suffix = randomUUID().slice(0, 8);
      const tenant = await prisma.tenant.create({
        data: { slug: `f1a-aud-${suffix}`, name: `F1a Audiência ${suffix}` },
      });
      tenantId = tenant.id;
      const user = await prisma.user.create({
        data: {
          name: `Responsável F1a ${suffix}`,
          email: `responsavel-${suffix}@teste.local`,
          passwordHash: "x",
        },
      });
      responsibleId = user.id;
      createdUserIds.push(user.id);
      const client = await prisma.client.create({
        data: { name: `Cliente F1a ${suffix}`, tenantId },
      });
      const process = await prisma.process.create({
        data: { clientId: client.id, area: "trabalhista", tenantId },
      });
      processId = process.id;
    });

    beforeEach(() => {
      sendMail.mockClear();
      notifyAgendaEvent.mockClear();
    });

    afterAll(async () => {
      if (tenantId) {
        await prisma.reminder.deleteMany({
          where: {
            OR: [
              { hearing: { processId } },
              { deadline: { processId } },
              { agendaEvent: { responsibleId } },
              { bookingId: { in: createdBookingIds } },
            ],
          },
        });
        await prisma.hearing.deleteMany({ where: { processId } });
        await prisma.deadline.deleteMany({ where: { processId } });
        await prisma.agendaEvent.deleteMany({ where: { responsibleId } });
        await prisma.booking.deleteMany({
          where: { id: { in: createdBookingIds } },
        });
        await prisma.process.deleteMany({ where: { tenantId } });
        await prisma.client.deleteMany({ where: { tenantId } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
        await prisma.tenant.delete({ where: { id: tenantId } });
      }
      await prisma.$disconnect();
    });

    it("4. audiência 14:30 de SP (datetime-local) grava 17:30Z", async () => {
      const hearing = await addHearing(
        processId,
        createHearingSchema.parse({
          date: "2030-09-30T14:30", // valor do <input type="datetime-local">
          type: "Instrução",
          responsibleId,
        }),
      );
      hearingId = hearing.id;
      const row = await prisma.hearing.findUniqueOrThrow({
        where: { id: hearing.id },
      });
      expect(iso(row.date)).toBe("2030-09-30T17:30:00.000Z");
      expect(hearing.date).toBe("2030-09-30T17:30:00.000Z");
    });

    it("5. audiência carregada volta a mostrar 14:30", async () => {
      const detail = await getProcessDetail(processId, tenantId);
      const hearing = detail?.hearings.find((h) => h.id === hearingId);
      expect(hearing).toBeDefined();
      expect(formatDateTimeBR(hearing?.date)).toBe("30/09/2030 14:30");
    });

    it("aviso de nova audiência ao escritório (e Google) usa 14:30", async () => {
      await pushAndNotifyHearing(hearingId);
      expect(notifyAgendaEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "audiencia",
          whenLabel: "30/09/2030 14:30",
        }),
      );
    });

    it("6. e-mail do lembrete da audiência mostra 14:30", async () => {
      await prisma.reminder.create({
        data: {
          hearingId,
          offsetMinutes: 60,
          scheduledFor: new Date(Date.now() - 60_000),
        },
      });
      const result = await sweepDueReminders();
      expect(result.sent).toBeGreaterThanOrEqual(1);
      const mail = sentTexts().find((m) => m.text.includes("Audiência:"));
      expect(mail?.text).toContain("Quando: 30/09/2030 14:30");
      expect(mail?.html).toContain("Quando: 30/09/2030 14:30");
    });

    it("remarcar pela API (PATCH) também é hora de SP: 01/10 09:00 → 12:00Z", async () => {
      await updateHearing(
        processId,
        hearingId,
        updateHearingSchema.parse({ date: "2030-10-01T09:00" }),
      );
      const row = await prisma.hearing.findUniqueOrThrow({
        where: { id: hearingId },
      });
      expect(iso(row.date)).toBe("2030-10-01T12:00:00.000Z");
      expect(formatDateTimeBR(row.date)).toBe("01/10/2030 09:00");
    });

    it("ISO com fuso continua aceito como o próprio instante", async () => {
      const hearing = await addHearing(
        processId,
        createHearingSchema.parse({
          date: "2030-09-30T17:30:00.000Z",
          type: "Conciliação",
        }),
      );
      expect(hearing.date).toBe("2030-09-30T17:30:00.000Z");
    });

    it("agenda: lembrete de evento com hora (14:30) e de dia inteiro, e prazo date-only", async () => {
      const suffix = randomUUID().slice(0, 8);
      const timed = await prisma.agendaEvent.create({
        data: {
          title: `Reunião F1a ${suffix}`,
          start: saoPauloDateTimeToInstant("2030-09-30", "14:30"),
          allDay: false,
          category: "REUNIAO",
          categorySource: "MANUAL",
          origin: "INTERNO",
          responsibleId,
        },
      });
      const allDay = await prisma.agendaEvent.create({
        data: {
          title: `Dia inteiro F1a ${suffix}`,
          start: toDateOnlyInstant("2030-09-30"),
          allDay: true,
          category: "OUTRO",
          categorySource: "MANUAL",
          origin: "INTERNO",
          responsibleId,
        },
      });
      const deadline = await prisma.deadline.create({
        data: {
          processId,
          title: `Prazo F1a ${suffix}`,
          dueDate: toDateOnlyInstant("2030-09-30"),
          responsibleId,
        },
      });
      const scheduledFor = new Date(Date.now() - 60_000);
      await prisma.reminder.createMany({
        data: [
          { agendaEventId: timed.id, offsetMinutes: 60, scheduledFor },
          { agendaEventId: allDay.id, offsetMinutes: 1440, scheduledFor },
          { deadlineId: deadline.id, offsetMinutes: 1440, scheduledFor },
        ],
      });

      await sweepDueReminders();
      const texts = sentTexts().map((m) => m.text);
      expect(texts.find((t) => t.includes(`Reunião F1a ${suffix}`))).toContain(
        "Quando: 30/09/2030 14:30",
      );
      expect(
        texts.find((t) => t.includes(`Dia inteiro F1a ${suffix}`)),
      ).toMatch(/Quando: 30\/09\/2030(\n|$)/);
      expect(texts.find((t) => t.includes(`Prazo F1a ${suffix}`))).toMatch(
        /Quando: 30\/09\/2030(\n|$)/,
      );

      await pushAndNotifyDeadline(deadline.id);
      expect(notifyAgendaEvent).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "prazo", whenLabel: "30/09/2030" }),
      );
    });

    it("agendamento confirmado às 21:30 de SP não troca de dia no aviso", async () => {
      const suffix = randomUUID().slice(0, 8);
      const booking = await prisma.booking.create({
        data: {
          clientName: `Cliente agendamento ${suffix}`,
          clientEmail: `cliente-${suffix}@teste.local`,
          clientPhone: "51999999999",
          lawyerName: "Advogada",
          lawyerEmail: `adv-${suffix}@teste.local`,
          preferredDate: "2030-09-30",
          preferredTime: "21:30",
        },
      });
      createdBookingIds.push(booking.id);
      await pushAndNotifyBooking(booking.id);
      // Antes: o instante (01/10 00:30Z) formatado em UTC → "01/10/2030".
      expect(notifyAgendaEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "agendamento",
          whenLabel: "30/09/2030 às 21:30",
        }),
      );
    });
  },
);
