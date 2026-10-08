/**
 * F2 — ocorrências de recorrência no fluxo NORMAL do Financeiro, contra
 * PostgreSQL REAL (WORKFLOW_DB_TEST_URL; sem a variável a suíte é pulada).
 * TZ=UTC, como produção.
 *
 * O repositório do Financeiro usa o `prisma` GLOBAL: aqui ele aponta para o
 * banco descartável — nunca para o DATABASE_URL do .env (karine_dev).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

import type { FinancialEntry } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  computeSummary,
  deleteEntry,
  deleteTitle,
  getEntry,
  listEntries,
  updateEntry,
} from "../finance-repository";
import { updateEntrySchema } from "../validation";
import {
  createFinancialRecurrence,
  pauseFinancialRecurrence,
  resumeFinancialRecurrence,
  syncFinancialRecurrences,
} from "./repository";
import { createRecurrenceSchema } from "./validation";

const NOW = new Date("2026-09-15T15:00:00.000Z"); // 15/09/2026 12:00 em SP
const at = (iso: string) => new Date(iso);

describe.skipIf(!isLocalDb)(
  "F2 — ocorrências recorrentes no Financeiro (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const tenantIds: string[] = [];
    let userId = 0;

    async function office() {
      const tenant = await prisma.tenant.create({
        data: { slug: `f2-fin-${randomUUID().slice(0, 8)}`, name: "F2 Fin" },
      });
      tenantIds.push(tenant.id);
      await prisma.tenantMembership.create({
        data: { tenantId: tenant.id, userId },
      });
      return tenant.id;
    }

    async function openAi(tenantId: string) {
      const rule = await createFinancialRecurrence(
        prisma,
        {
          tenantId,
          actorId: userId,
          data: createRecurrenceSchema.parse({
            description: "OpenAI",
            amount: 100,
            category: "softwares_sistemas",
            frequency: "MONTHLY",
            startDate: "2026-09-20",
          }),
        },
        { horizonMonths: 2, now: NOW },
      );
      const rows = await prisma.financialEntry.findMany({
        where: { recurrenceId: rule.id },
        orderBy: { dueDate: "asc" },
      });
      return { rule, rows };
    }

    const byPeriod = (rows: FinancialEntry[], period: string) =>
      rows.find((row) => row.recurrencePeriod === period)!;
    const reload = (recurrenceId: number) =>
      prisma.financialEntry.findMany({
        where: { recurrenceId },
        orderBy: { dueDate: "asc" },
      });
    /** Entrada pelo MESMO schema da API de lançamentos. */
    const patchEntry = (id: number, tenantId: string, body: unknown) =>
      updateEntry(id, tenantId, updateEntrySchema.parse(body), userId);

    beforeAll(async () => {
      const user = await prisma.user.create({
        data: {
          name: `F2 Fin ${suffix}`,
          email: `f2-fin-${suffix}@f2.local`,
          passwordHash: "x",
        },
      });
      userId = user.id;
    });

    afterAll(async () => {
      if (tenantIds.length > 0) {
        await prisma.financialEntry.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await prisma.financialRecurrence.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await prisma.auditLog.deleteMany({
          where: {
            OR: [{ tenantId: { in: tenantIds } }, { actorId: userId }],
          },
        });
        await prisma.tenantMembership.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
      if (userId) await prisma.user.delete({ where: { id: userId } });
      await prisma.$disconnect();
    });

    it("23. ocorrência recorrente não pode ser excluída fisicamente (avulso nem título) — orienta cancelar", async () => {
      const tenantId = await office();
      const { rows } = await openAi(tenantId);
      const november = byPeriod(rows, "2026-11");
      for (const attempt of [
        () => deleteEntry(november.id, tenantId, userId),
        () => deleteTitle(november.id, tenantId, userId),
      ]) {
        await expect(attempt()).rejects.toMatchObject({
          status: 409,
          message: expect.stringContaining('Use "Cancelar"'),
        });
      }
      expect(
        await prisma.financialEntry.count({ where: { id: november.id } }),
      ).toBe(1);
    });

    it("24/22. cancelar uma ocorrência = pular o período: a linha fica e a sync não recria", async () => {
      const tenantId = await office();
      const { rule, rows } = await openAi(tenantId);
      const november = byPeriod(rows, "2026-11");
      await patchEntry(november.id, tenantId, {
        canceled: true,
        cancelReason: "OpenAI de novembro dispensado",
      });

      await syncFinancialRecurrences(
        prisma,
        { tenantId },
        { horizonMonths: 2, now: NOW },
      );
      await syncFinancialRecurrences(
        prisma,
        { tenantId },
        { horizonMonths: 2, now: at("2026-11-02T15:00:00Z") },
      );
      const after = await reload(rule.id);
      expect(
        after.filter((r) => r.recurrencePeriod === "2026-11"),
      ).toHaveLength(1);
      expect(byPeriod(after, "2026-11")).toMatchObject({
        id: november.id,
        cancelReason: "OpenAI de novembro dispensado",
        cancelSource: null,
      });
      expect(byPeriod(after, "2026-11").canceledAt).not.toBeNull();
      // os outros meses seguem normais
      expect(after.map((r) => r.recurrencePeriod)).toEqual([
        "2026-09",
        "2026-10",
        "2026-11",
        "2026-12",
        "2027-01",
      ]);
    });

    it("18. cancelamento MANUAL nunca é reaberto pela reativação — mesmo de uma ocorrência que a pausa tinha cancelado", async () => {
      const tenantId = await office();
      const { rule } = await openAi(tenantId);
      await pauseFinancialRecurrence(
        prisma,
        { tenantId, id: rule.id, actorId: userId },
        { horizonMonths: 2, now: NOW },
      );
      const paused = await reload(rule.id);
      expect(byPeriod(paused, "2026-10").cancelSource).toBe("RECURRENCE_PAUSE");
      expect(byPeriod(paused, "2026-11").cancelSource).toBe("RECURRENCE_PAUSE");

      // Novembro: usuário reabre e cancela de novo, à mão → vira manual.
      const novemberId = byPeriod(paused, "2026-11").id;
      await patchEntry(novemberId, tenantId, { canceled: false });
      expect(
        (await prisma.financialEntry.findUnique({ where: { id: novemberId } }))
          ?.cancelSource,
      ).toBeNull();
      await patchEntry(novemberId, tenantId, {
        canceled: true,
        cancelReason: "Recorrência pausada", // mesmo texto do automático
      });

      await resumeFinancialRecurrence(
        prisma,
        { tenantId, id: rule.id, actorId: userId },
        { horizonMonths: 2, now: at("2026-09-16T15:00:00Z") },
      );
      const resumed = await reload(rule.id);
      expect(byPeriod(resumed, "2026-10").canceledAt).toBeNull(); // automático: reaberto
      expect(byPeriod(resumed, "2026-11").canceledAt).not.toBeNull(); // manual: fica
      expect(byPeriod(resumed, "2026-11").cancelSource).toBeNull();
    });

    it("baixa manual de ocorrência cancelada pela pausa tira a marca automática", async () => {
      const tenantId = await office();
      const { rule } = await openAi(tenantId);
      await pauseFinancialRecurrence(
        prisma,
        { tenantId, id: rule.id, actorId: userId },
        { horizonMonths: 2, now: NOW },
      );
      const october = byPeriod(await reload(rule.id), "2026-10");
      await patchEntry(october.id, tenantId, {
        paid: true,
        paidAt: "2026-09-15",
      });
      expect(
        await prisma.financialEntry.findUnique({ where: { id: october.id } }),
      ).toMatchObject({ canceledAt: null, cancelSource: null });
    });

    it("6/34. ocorrências entram nos cálculos existentes como despesa normal; lançamentos antigos seguem iguais", async () => {
      const tenantId = await office();
      const legacy = await prisma.financialEntry.create({
        data: {
          tenantId,
          type: "despesa",
          description: "Aluguel avulso",
          amount: 2000,
          dueDate: at("2026-10-05T15:00:00Z"),
        },
      });
      const { rows } = await openAi(tenantId);

      const summary = await computeSummary(
        tenantId,
        undefined,
        "2026-10-01",
        "2026-10-31",
      );
      expect(summary.aPagar).toBe(2000 + 3 * 100);
      expect(summary.periodo.despesas).toBe(2000 + 100);

      const list = await listEntries(
        { type: "despesa", from: "2026-09-01", to: "2026-11-30" },
        tenantId,
      );
      expect(list.total).toBe(4);
      expect(list.entries.map((e) => e.description).sort()).toEqual([
        "Aluguel avulso",
        "OpenAI",
        "OpenAI",
        "OpenAI",
      ]);

      const detail = await getEntry(byPeriod(rows, "2026-10").id, tenantId);
      expect(detail?.entry).toMatchObject({
        type: "despesa",
        amount: 100,
        recurrencePeriod: "2026-10",
      });
      expect(detail?.title).toHaveLength(1);

      const legacyDetail = await getEntry(legacy.id, tenantId);
      expect(legacyDetail?.entry).toMatchObject({
        recurrenceId: null,
        recurrencePeriod: null,
        cancelSource: null,
      });
      // lançamento avulso continua podendo ser excluído normalmente
      await deleteEntry(legacy.id, tenantId, userId);
      expect(
        await prisma.financialEntry.count({ where: { id: legacy.id } }),
      ).toBe(0);
    });
  },
);
