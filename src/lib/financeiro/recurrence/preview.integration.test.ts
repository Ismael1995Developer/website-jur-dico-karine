/**
 * F3 — a PRÉVIA da tela coincide com o que o backend realmente cria, contra
 * PostgreSQL REAL (WORKFLOW_DB_TEST_URL, banco descartável; sem a variável a
 * suíte é pulada). Roda com TZ=UTC. O `prisma` global aponta para uma porta
 * sem servidor (o repositório recebe `db`).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: { url: "postgresql://ninguem@127.0.0.1:1/sem_banco_test" },
      },
    }),
  };
});

import type { PrismaClient } from "@prisma/client";
import { dateOnlyKey } from "@/lib/datas";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  EMPTY_RECURRENCE_FORM,
  previewInputFrom,
  validateCreate,
} from "./form";
import {
  PREVIEW_MINIMUM,
  previewRecurrenceCreation as previewWith,
  type RecurrencePreviewInput,
} from "./preview";
import { createFinancialRecurrence } from "./repository";
import type { RecurrenceFrequency } from "./schedule";

// Casos escritos com o horizonte M+2 — fixado aqui e nas chamadas ao
// repositório (`horizonMonths`); o padrão configurável é coberto em
// schedule.test.ts.
const LEGACY_HORIZON = 2;
const previewRecurrenceCreation = (
  input: RecurrencePreviewInput,
  today: string,
) => previewWith(input, today, PREVIEW_MINIMUM, LEGACY_HORIZON);

describe.skipIf(!isLocalDb)(
  "F3 — prévia = criação real (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const db: PrismaClient = createTestPrisma();
    let tenantId = "";
    let userId = 0;

    beforeAll(async () => {
      const suffix = randomUUID().slice(0, 8);
      const tenant = await db.tenant.create({
        data: { slug: `f3-prev-${suffix}`, name: `F3 Prévia ${suffix}` },
      });
      tenantId = tenant.id;
      const user = await db.user.create({
        data: {
          name: `F3 ${suffix}`,
          email: `f3-${suffix}@f3.local`,
          passwordHash: "x",
        },
      });
      userId = user.id;
      await db.tenantMembership.create({ data: { tenantId, userId } });
    });

    afterAll(async () => {
      if (tenantId) {
        await db.financialEntry.deleteMany({ where: { tenantId } });
        await db.financialRecurrence.deleteMany({ where: { tenantId } });
        await db.auditLog.deleteMany({ where: { tenantId } });
        await db.tenantMembership.deleteMany({ where: { tenantId } });
        await db.tenant.delete({ where: { id: tenantId } });
      }
      if (userId) await db.user.delete({ where: { id: userId } });
      await db.$disconnect();
    });

    it.each([
      [
        "mensal a partir de 20/10",
        "MONTHLY",
        "1",
        "2026-10-20",
        "",
        "2026-09-15",
      ],
      ["mensal dia 31", "MONTHLY", "1", "2027-01-31", "", "2027-01-10"],
      [
        "período atual já vencido",
        "MONTHLY",
        "1",
        "2026-09-10",
        "",
        "2026-09-15",
      ],
      [
        "início antigo (sem retroativo)",
        "MONTHLY",
        "1",
        "2025-01-10",
        "",
        "2026-09-15",
      ],
      ["bimestral", "MONTHLY", "2", "2026-08-31", "", "2026-09-15"],
      ["quinzenal", "WEEKLY", "2", "2026-09-28", "", "2026-09-15"],
      [
        "semanal na virada do ano",
        "WEEKLY",
        "1",
        "2026-12-17",
        "",
        "2026-12-20",
      ],
      ["anual 29/02", "YEARLY", "1", "2028-02-29", "", "2028-01-10"],
      [
        "início depois do horizonte",
        "MONTHLY",
        "1",
        "2027-03-05",
        "",
        "2026-09-15",
      ],
      [
        "com data final",
        "MONTHLY",
        "1",
        "2026-10-01",
        "2026-10-31",
        "2026-09-15",
      ],
    ] as const)(
      "%s: lançamentos criados = prévia",
      async (_label, frequency, interval, startDate, endDate, todayKey) => {
        const values = {
          ...EMPTY_RECURRENCE_FORM,
          description: `Prévia ${_label}`,
          amount: "100,00",
          category: "softwares_sistemas",
          frequency: frequency as RecurrenceFrequency,
          interval,
          startDate,
          endDate,
        };
        const validated = validateCreate(values);
        if (!validated.ok) throw new Error(JSON.stringify(validated.errors));

        const preview = previewRecurrenceCreation(
          {
            frequency: values.frequency,
            interval: Number(interval),
            startDate,
            endDate: endDate || null,
          },
          todayKey,
        );
        const rule = await createFinancialRecurrence(
          db,
          { tenantId, actorId: userId, data: validated.data },
          // meio-dia de São Paulo do "hoje" do caso
          { horizonMonths: 2, now: new Date(`${todayKey}T15:00:00.000Z`) },
        );
        const rows = await db.financialEntry.findMany({
          where: { recurrenceId: rule.id },
          orderBy: { dueDate: "asc" },
        });
        expect(
          rows.map((row) => ({
            period: row.recurrencePeriod,
            dueDate: dateOnlyKey(row.dueDate),
          })),
        ).toEqual(preview.createdNow);
        expect(rule.generateFrom).toBe(preview.generateFrom);
        expect(rule.dueDay).toBe(preview.schedule.dueDay);
      },
    );

    /* ------------------- F3-H: dia do vencimento na criação ------------------ */

    /** Cria pelo MESMO caminho da tela (formulário → validateCreate) e devolve
     * a prévia calculada a partir do mesmo formulário + o que o banco gravou. */
    async function createLikeTheScreen(
      label: string,
      form: {
        frequency: RecurrenceFrequency;
        startDate: string;
        dueDay: string;
        interval?: string;
      },
      todayKey: string,
    ) {
      const values = {
        ...EMPTY_RECURRENCE_FORM,
        description: `dueDay ${label}`,
        amount: "100,00",
        category: "softwares_sistemas",
        interval: "1",
        ...form,
      };
      const validated = validateCreate(values);
      if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
      const input = previewInputFrom(values);
      if (!input) throw new Error("prévia indisponível");
      const preview = previewRecurrenceCreation(input, todayKey);
      const rule = await createFinancialRecurrence(
        db,
        { tenantId, actorId: userId, data: validated.data },
        { horizonMonths: 2, now: new Date(`${todayKey}T15:00:00.000Z`) },
      );
      const rows = await db.financialEntry.findMany({
        where: { recurrenceId: rule.id },
        orderBy: { dueDate: "asc" },
      });
      const created = rows.map((row) => ({
        period: row.recurrencePeriod,
        dueDate: dateOnlyKey(row.dueDate),
      }));
      return { rule, preview, created };
    }

    it.each([
      // rótulo, frequência, início, dueDay do campo, hoje, vencimentos esperados
      [
        "mensal sem dueDay usa o dia do início",
        "MONTHLY",
        "2026-10-07",
        "",
        "2026-10-01",
        ["2026-10-07", "2026-11-07", "2026-12-07"],
      ],
      [
        "mensal dueDay 20 (OpenAI: início 01/10)",
        "MONTHLY",
        "2026-10-01",
        "20",
        "2026-10-01",
        ["2026-10-20", "2026-11-20", "2026-12-20"],
      ],
      [
        "mensal dueDay 31: fim de mês",
        "MONTHLY",
        "2027-01-01",
        "31",
        "2027-01-10",
        ["2027-01-31", "2027-02-28", "2027-03-31"],
      ],
      [
        "anual dueDay 15 (mês do início)",
        "YEARLY",
        "2026-11-01",
        "15",
        "2026-10-01",
        ["2026-11-15"],
      ],
      [
        "primeira ocorrência vencida usa o dia escolhido",
        "MONTHLY",
        "2026-10-01",
        "5",
        "2026-10-20",
        ["2026-10-05", "2026-11-05", "2026-12-05"],
      ],
    ] as const)(
      "%s: banco = prévia",
      async (label, frequency, startDate, dueDay, todayKey, expected) => {
        const { rule, preview, created } = await createLikeTheScreen(
          label,
          { frequency, startDate, dueDay },
          todayKey,
        );
        expect(created).toEqual(preview.createdNow);
        expect(created.map((o) => o.dueDate)).toEqual(expected);
        expect(rule.dueDay).toBe(preview.schedule.dueDay);
        expect(rule.dueDay).toBe(
          dueDay ? Number(dueDay) : Number(startDate.slice(8, 10)),
        );
        // startDate continua sendo a âncora; o período não muda
        expect(rule.startDate).toBe(startDate);
        expect(created[0].period).toBe(
          frequency === "MONTHLY"
            ? startDate.slice(0, 7)
            : startDate.slice(0, 4),
        );
      },
    );

    /* ----------- F3.1: nenhum vencimento antes da data de início ----------- */

    it.each([
      // rótulo, frequência, intervalo, início, dueDay, hoje, vencimentos esperados
      [
        "mensal: início 25/10, dia 5 → começa em 05/11",
        "MONTHLY",
        "1",
        "2026-10-25",
        "5",
        "2026-10-01",
        ["2026-11-05", "2026-12-05"],
      ],
      [
        "mensal interval 2: início 25/10, dia 5 → 05/12 (sem novembro)",
        "MONTHLY",
        "2",
        "2026-10-25",
        "5",
        "2026-10-01",
        ["2026-12-05"],
      ],
      [
        "início hoje (20/10) depois do dia 5 → não nasce vencido",
        "MONTHLY",
        "1",
        "2026-10-20",
        "5",
        "2026-10-20",
        ["2026-11-05", "2026-12-05"],
      ],
      [
        "anual: início 25/11, dia 5 → só no ano seguinte (além de M+2)",
        "YEARLY",
        "1",
        "2026-11-25",
        "5",
        "2026-10-01",
        [],
      ],
      [
        "semanal sem mudança",
        "WEEKLY",
        "2",
        "2026-10-25",
        "",
        "2026-10-01",
        ["2026-10-25", "2026-11-08", "2026-11-22", "2026-12-06", "2026-12-20"],
      ],
      [
        "início antigo + generateFrom atual: sem retroativo",
        "MONTHLY",
        "1",
        "2025-01-25",
        "5",
        "2026-10-15",
        ["2026-10-05", "2026-11-05", "2026-12-05"],
      ],
    ] as const)(
      "F3.1 — %s: banco = prévia",
      async (
        label,
        frequency,
        interval,
        startDate,
        dueDay,
        todayKey,
        expected,
      ) => {
        const { rule, preview, created } = await createLikeTheScreen(
          label,
          { frequency, startDate, dueDay, interval },
          todayKey,
        );
        expect(created).toEqual(preview.createdNow);
        expect(created.map((o) => o.dueDate)).toEqual(expected);
        expect(
          created.every((o) => o.dueDate !== null && o.dueDate >= startDate),
        ).toBe(true);
        expect(rule.startDate).toBe(startDate);
        // a lista ("próximo vencimento") e a prévia seguem a mesma regra
        expect(
          [...preview.createdNow, ...preview.later].every(
            (o) => o.dueDate >= startDate,
          ),
        ).toBe(true);
      },
    );

    it("primeira ocorrência vencida: a prévia avisa e o lançamento nasce vencido no dia escolhido", async () => {
      const { preview, rule } = await createLikeTheScreen(
        "aviso de vencido",
        { frequency: "MONTHLY", startDate: "2026-10-01", dueDay: "5" },
        "2026-10-20",
      );
      expect(preview.overdue.map((o) => o.dueDate)).toEqual(["2026-10-05"]);
      expect(rule.occurrences[0]).toMatchObject({ status: "vencido" });
      expect(rule.occurrences[0].dueDate.slice(0, 10)).toBe("2026-10-05");
    });

    it("semanal + dueDay: o repositório recusa (400), sem criar nada", async () => {
      const before = await db.financialRecurrence.count({
        where: { tenantId },
      });
      await expect(
        createFinancialRecurrence(
          db,
          {
            tenantId,
            actorId: userId,
            data: {
              type: "despesa",
              description: "Semanal com dia",
              amount: 10,
              category: "softwares_sistemas",
              frequency: "WEEKLY",
              interval: 1,
              startDate: "2026-10-05",
              dueDay: 5,
            },
          },
          { horizonMonths: 2, now: new Date("2026-10-01T15:00:00.000Z") },
        ),
      ).rejects.toMatchObject({
        status: 400,
        message: "Recorrência semanal não tem dia de vencimento",
      });
      expect(await db.financialRecurrence.count({ where: { tenantId } })).toBe(
        before,
      );
    });

    it.each([0, 32])(
      "dueDay %i: o repositório recusa (400)",
      async (dueDay) => {
        await expect(
          createFinancialRecurrence(db, {
            tenantId,
            actorId: userId,
            data: {
              type: "despesa",
              description: "Dia inválido",
              amount: 10,
              category: "softwares_sistemas",
              frequency: "MONTHLY",
              interval: 1,
              startDate: "2026-10-05",
              dueDay,
            },
          }),
        ).rejects.toMatchObject({
          status: 400,
          message: "Dia de vencimento entre 1 e 31",
        });
      },
    );
  },
);
