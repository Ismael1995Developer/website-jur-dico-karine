/**
 * F3-H — geração agendada (cron) contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável; sem a variável a suíte é pulada). Roda com TZ=UTC.
 *
 * A varredura lista TODOS os escritórios elegíveis do banco — inclusive os de
 * outras suítes rodando em paralelo. Para não escrever nos dados delas, a
 * `syncFinancialRecurrences` real só roda nos escritórios criados AQUI; nos
 * demais o wrapper devolve zero sem tocar no banco. O mesmo wrapper simula a
 * falha de um escritório. A consulta de elegibilidade é a real.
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

const control = vi.hoisted(() => ({
  own: new Set<string>(),
  poisoned: new Set<string>(),
  calls: [] as string[],
}));

vi.mock("./repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./repository")>();
  return {
    ...actual,
    syncFinancialRecurrences: vi.fn(
      async (...args: Parameters<typeof actual.syncFinancialRecurrences>) => {
        const [, input] = args;
        if (!control.own.has(input.tenantId)) {
          return { recurrences: 0, created: 0 };
        }
        control.calls.push(input.tenantId);
        if (control.poisoned.has(input.tenantId)) {
          throw new Error("falha simulada no escritório");
        }
        return actual.syncFinancialRecurrences(...args);
      },
    ),
  };
});

import type { PrismaClient } from "@prisma/client";
import { dateOnlyKey } from "@/lib/datas";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  dbUrl,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  createFinancialRecurrence,
  pauseFinancialRecurrence,
} from "./repository";
import { sweepFinancialRecurrences } from "./sweep";
import { createRecurrenceSchema } from "./validation";

/** Criação em 15/09/2026 → lança 09, 10 e 11 (M+2 = 30/11). */
const CREATED_AT = new Date("2026-09-15T15:00:00.000Z");
/** Cron em 05/10/2026 → M+2 = 31/12: falta só dezembro. */
const CRON_AT = new Date("2026-10-05T09:00:00.000Z");

describe.skipIf(!isLocalDb)(
  "F3-H — cron das despesas recorrentes (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const db: PrismaClient = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenantIds: string[] = [];
    let userId = 0;

    async function office(label: string) {
      const tenant = await db.tenant.create({
        data: {
          slug: `f3h-${label}-${randomUUID().slice(0, 8)}`,
          name: `F3-H ${label} ${suffix}`,
        },
      });
      tenantIds.push(tenant.id);
      control.own.add(tenant.id);
      await db.tenantMembership.create({
        data: { tenantId: tenant.id, userId },
      });
      return tenant.id;
    }

    function rule(tenantId: string, description: string, startDate: string) {
      return createFinancialRecurrence(
        db,
        {
          tenantId,
          actorId: userId,
          data: createRecurrenceSchema.parse({
            description,
            amount: 100,
            category: "softwares_sistemas",
            frequency: "MONTHLY",
            startDate,
          }),
        },
        { horizonMonths: 2, now: CREATED_AT },
      );
    }

    const periodsOf = async (tenantId: string) =>
      (
        await db.financialEntry.findMany({
          where: { tenantId },
          select: { recurrencePeriod: true, dueDate: true, tenantId: true },
          orderBy: [{ recurrenceId: "asc" }, { dueDate: "asc" }],
        })
      ).map((row) => `${row.recurrencePeriod}@${dateOnlyKey(row.dueDate)}`);

    let tenantA = "";
    let tenantB = "";
    let tenantEmpty = "";
    let tenantPaused = "";
    let tenantSuspended = "";
    let tenantPoisoned = "";

    beforeAll(async () => {
      const user = await db.user.create({
        data: {
          name: `F3-H ${suffix}`,
          email: `f3h-${suffix}@f3h.local`,
          passwordHash: "x",
        },
      });
      userId = user.id;

      tenantA = await office("a");
      tenantB = await office("b");
      tenantEmpty = await office("vazio");
      tenantPaused = await office("pausado");
      tenantSuspended = await office("suspenso");
      tenantPoisoned = await office("falha");

      await rule(tenantA, "OpenAI A", "2026-09-20");
      await rule(tenantB, "Hospedagem B", "2026-09-10");
      await rule(tenantB, "Contador B", "2026-10-05");
      const paused = await rule(tenantPaused, "Pausada", "2026-09-20");
      await pauseFinancialRecurrence(
        db,
        { tenantId: tenantPaused, id: paused.id, actorId: userId },
        { horizonMonths: 2, now: CREATED_AT },
      );
      await rule(tenantPoisoned, "Falha", "2026-09-20");
      // Escritório suspenso: a regra ATIVA existe (criada quando estava ativo).
      await rule(tenantSuspended, "Suspenso", "2026-09-20");
      await db.tenant.update({
        where: { id: tenantSuspended },
        data: { status: "SUSPENDED" },
      });
    });

    afterAll(async () => {
      if (tenantIds.length) {
        const where = { tenantId: { in: tenantIds } };
        await db.financialEntry.deleteMany({ where });
        await db.financialRecurrence.deleteMany({ where });
        await db.auditLog.deleteMany({ where });
        await db.tenantMembership.deleteMany({ where });
        await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
      if (userId) await db.user.delete({ where: { id: userId } });
      await db.$disconnect();
    });

    it("sincroniza os escritórios elegíveis, isola a falha e não duplica", async () => {
      const beforeA = await periodsOf(tenantA);
      const beforeB = await periodsOf(tenantB);
      const beforePoisoned = await periodsOf(tenantPoisoned);
      expect(beforeA).toEqual([
        "2026-09@2026-09-20",
        "2026-10@2026-10-20",
        "2026-11@2026-11-20",
      ]);

      control.poisoned.add(tenantPoisoned);
      control.calls.length = 0;
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const first = await sweepFinancialRecurrences(db, {
        horizonMonths: 2,
        now: CRON_AT,
      });
      const logged = errors.mock.calls.map((args) => args.join(" "));
      errors.mockRestore();

      // Só ATIVOS com regra ATIVA: vazio, pausado e suspenso ficam de fora.
      expect(new Set(control.calls)).toEqual(
        new Set([tenantA, tenantB, tenantPoisoned]),
      );
      // 4. escritório com recorrência ativa → sincroniza até M+2 (dezembro)
      expect(await periodsOf(tenantA)).toEqual([
        ...beforeA,
        "2026-12@2026-12-20",
      ]);
      // 7. A não interfere em B: cada um só ganha as próprias ocorrências
      expect(await periodsOf(tenantB)).toEqual([
        "2026-09@2026-09-10",
        "2026-10@2026-10-10",
        "2026-11@2026-11-10",
        "2026-12@2026-12-10",
        "2026-10@2026-10-05",
        "2026-11@2026-11-05",
        "2026-12@2026-12-05",
      ]);
      expect(beforeB).toHaveLength(5);
      // 8. falha de um escritório: contada, logada e sem impedir os demais
      expect(first.failed).toBe(1);
      expect(await periodsOf(tenantPoisoned)).toEqual(beforePoisoned);
      expect(logged).toEqual([
        `[cron/financial-recurrences] falha no escritório ${tenantPoisoned}: falha simulada no escritório`,
      ]);
      // Contagens exatas (escritórios de outras suítes somam zero).
      expect(first.recurrences).toBe(3);
      expect(first.created).toBe(3);
      expect(first.tenants).toBeGreaterThanOrEqual(3);
      // pausado/suspenso/vazio: nada gerado
      expect(await periodsOf(tenantEmpty)).toEqual([]);
      expect(
        (await periodsOf(tenantPaused)).some((p) => p.startsWith("2026-12")),
      ).toBe(false);
      expect(
        (await periodsOf(tenantSuspended)).some((p) => p.startsWith("2026-12")),
      ).toBe(false);
      // 9. nada sensível no log (URL/senha do banco)
      const password = new URL(dbUrl).password;
      for (const line of logged) {
        expect(line).not.toContain(dbUrl);
        if (password) expect(line).not.toContain(password);
      }

      // 6. chamada repetida → zero duplicação
      control.poisoned.clear();
      const again = await sweepFinancialRecurrences(db, {
        horizonMonths: 2,
        now: CRON_AT,
      });
      expect(again.failed).toBe(0);
      // o escritório que falhou agora recupera o que faltava
      expect(again.created).toBe(1);
      const third = await sweepFinancialRecurrences(db, {
        horizonMonths: 2,
        now: CRON_AT,
      });
      expect(third).toMatchObject({ failed: 0, created: 0, recurrences: 4 });
      expect(await periodsOf(tenantA)).toEqual([
        ...beforeA,
        "2026-12@2026-12-20",
      ]);
      const dupes = await db.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM (
          SELECT "recurrenceId", "recurrencePeriod" FROM "FinancialEntry"
          WHERE "tenantId" = ANY(${tenantIds})
          GROUP BY 1, 2 HAVING count(*) > 1
        ) d`;
      expect(Number(dupes[0].n)).toBe(0);
    });

    it("5. sem recorrências elegíveis próprias: sucesso com zero", async () => {
      control.calls.length = 0;
      const own = new Set(control.own);
      control.own.clear();
      control.own.add(tenantEmpty);
      try {
        const result = await sweepFinancialRecurrences(db, {
          horizonMonths: 2,
          now: CRON_AT,
        });
        expect(result).toMatchObject({ failed: 0, created: 0, recurrences: 0 });
        expect(control.calls).toEqual([]);
      } finally {
        for (const id of own) control.own.add(id);
      }
    });
  },
);
