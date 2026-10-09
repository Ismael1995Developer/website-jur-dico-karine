/**
 * F2 — despesas recorrentes contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável já migrado; sem a variável a suíte é pulada). Roda com
 * TZ=UTC, como produção. "Hoje" é fixo (15/09/2026, meio-dia de SP) via
 * `options.now`.
 *
 * O `prisma` GLOBAL aponta para uma porta SEM servidor: o módulo de
 * recorrência recebe `db` e nunca pode cair no singleton — se cair, a suíte
 * quebra. Cada teste que sincroniza o tenant inteiro usa um escritório
 * próprio (a sync é por tenant).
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

import { Prisma, type FinancialEntry, type PrismaClient } from "@prisma/client";
import { dateOnlyKey } from "@/lib/datas";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import {
  createFinancialRecurrence,
  deleteFinancialRecurrence,
  endFinancialRecurrence,
  getFinancialRecurrence,
  listFinancialRecurrences,
  pauseFinancialRecurrence,
  resumeFinancialRecurrence,
  syncFinancialRecurrences,
  updateFinancialRecurrence,
} from "./repository";
import type { RecurrenceSyncResult } from "./types";
import {
  createRecurrenceSchema,
  type RecurrenceUpdateInput,
} from "./validation";

const NOW = new Date("2026-09-15T15:00:00.000Z"); // 15/09/2026 12:00 em SP
const at = (iso: string) => new Date(iso);
// Casos escritos com o horizonte M+2; o padrão configurável é coberto em
// schedule.test.ts.
const LEGACY_HORIZON = 2;

const OPENAI = {
  description: "OpenAI",
  amount: 100,
  category: "softwares_sistemas",
  paymentMethod: "cartao",
  notes: "Plano mensal",
  frequency: "MONTHLY",
  startDate: "2026-09-20",
};

describe.skipIf(!isLocalDb)(
  "F2 — despesas recorrentes (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const db: PrismaClient = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenantIds: string[] = [];
    const userIds: number[] = [];
    let tenantA = "";
    let tenantB = "";
    let userA = 0;
    let userB = 0;
    let inactiveA = 0;
    let outsider = 0;

    async function newUser(name: string, active = true) {
      const user = await db.user.create({
        data: {
          name: `${name} ${suffix}`,
          email: `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@f2.local`,
          passwordHash: "x",
          status: active ? "ACTIVE" : "INACTIVE",
          active,
        },
      });
      userIds.push(user.id);
      return user.id;
    }

    /** Escritório novo (a sync é por tenant) com userA como membro. */
    async function office(members: number[] = [userA]) {
      const tenant = await db.tenant.create({
        data: {
          slug: `f2-${randomUUID().slice(0, 8)}`,
          name: `F2 Recorrência ${suffix}`,
        },
      });
      tenantIds.push(tenant.id);
      for (const userId of members) {
        await db.tenantMembership.create({
          data: { tenantId: tenant.id, userId },
        });
      }
      return tenant.id;
    }

    function create(
      overrides: Record<string, unknown> = {},
      { now = NOW, tenantId = tenantA, actorId = userA } = {},
    ) {
      return createFinancialRecurrence(
        db,
        {
          tenantId,
          actorId,
          data: createRecurrenceSchema.parse({ ...OPENAI, ...overrides }),
        },
        { now, horizonMonths: LEGACY_HORIZON },
      );
    }

    const update = (
      id: number,
      data: RecurrenceUpdateInput,
      { now = NOW, tenantId = tenantA } = {},
    ) =>
      updateFinancialRecurrence(
        db,
        { tenantId, id, actorId: userA, data },
        { now, horizonMonths: LEGACY_HORIZON },
      );
    const pause = (id: number, now = NOW, tenantId = tenantA) =>
      pauseFinancialRecurrence(
        db,
        { tenantId, id, actorId: userA },
        { now, horizonMonths: LEGACY_HORIZON },
      );
    const resume = (id: number, now = NOW, tenantId = tenantA) =>
      resumeFinancialRecurrence(
        db,
        { tenantId, id, actorId: userA },
        { now, horizonMonths: LEGACY_HORIZON },
      );
    const end = (id: number, now = NOW, tenantId = tenantA) =>
      endFinancialRecurrence(
        db,
        { tenantId, id, actorId: userA },
        { now, horizonMonths: LEGACY_HORIZON },
      );
    const sync = (
      tenantId: string,
      now = NOW,
      client: Prisma.TransactionClient | PrismaClient = db,
    ) =>
      syncFinancialRecurrences(
        client,
        { tenantId },
        { now, horizonMonths: LEGACY_HORIZON },
      );

    /** Ocorrências da regra em ordem de vencimento. */
    const rowsOf = (recurrenceId: number) =>
      db.financialEntry.findMany({
        where: { recurrenceId },
        orderBy: { dueDate: "asc" },
      });
    const schedule = (rows: FinancialEntry[]) =>
      rows.map((row) => [row.recurrencePeriod, dateOnlyKey(row.dueDate)]);
    const byPeriod = (rows: FinancialEntry[], period: string) => {
      const row = rows.find((r) => r.recurrencePeriod === period);
      if (!row) throw new Error(`sem ocorrência ${period}`);
      return row;
    };

    beforeAll(async () => {
      userA = await newUser("Ana");
      userB = await newUser("Bruno");
      inactiveA = await newUser("Inativo", false);
      outsider = await newUser("Forasteiro");
      tenantA = await office([userA, inactiveA]);
      tenantB = await office([userB]);
    });

    afterAll(async () => {
      if (tenantIds.length > 0) {
        await db.financialEntry.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await db.financialRecurrence.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await db.auditLog.deleteMany({
          where: {
            OR: [{ tenantId: { in: tenantIds } }, { actorId: { in: userIds } }],
          },
        });
        await db.tenantMembership.deleteMany({
          where: { tenantId: { in: tenantIds } },
        });
        await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
      if (userIds.length > 0) {
        await db.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await db.$disconnect();
    });

    /* ------------------------------ criação ------------------------------ */

    it("1/2. OpenAI R$ 100 mensal: gera setembro, outubro e novembro (M+2), um FinancialEntry normal por mês", async () => {
      const rule = await create();
      expect(rule).toMatchObject({
        status: "ATIVA",
        type: "despesa",
        amount: 100,
        frequency: "MONTHLY",
        interval: 1,
        startDate: "2026-09-20",
        dueDay: 20,
        generateFrom: "2026-09-20",
        counts: { total: 3, open: 3, paid: 0, canceled: 0 },
        nextDueDate: "2026-09-20",
      });
      const rows = await rowsOf(rule.id);
      expect(schedule(rows)).toEqual([
        ["2026-09", "2026-09-20"],
        ["2026-10", "2026-10-20"],
        ["2026-11", "2026-11-20"],
      ]);
      for (const row of rows) {
        expect(row).toMatchObject({
          tenantId: tenantA,
          type: "despesa",
          description: "OpenAI",
          category: "softwares_sistemas",
          paymentMethod: "cartao",
          notes: "Plano mensal",
          clientId: null,
          processId: null,
          installmentGroupId: null,
          installmentNumber: 1,
          installmentTotal: 1,
          paidAt: null,
          canceledAt: null,
          cancelSource: null,
          createdById: userA,
          recurrenceId: rule.id,
        });
        expect(Number(row.amount)).toBe(100);
        // date-only: meio-dia de SP (15:00Z), a convenção aprovada
        expect(row.dueDate.toISOString().slice(10)).toBe("T15:00:00.000Z");
      }
    });

    it("14. sem retroativo: início em 01/2025 criado hoje começa no período atual", async () => {
      const rule = await create({ startDate: "2025-01-10" });
      expect(rule.generateFrom).toBe("2026-09-15");
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-09", "2026-09-10"],
        ["2026-10", "2026-10-10"],
        ["2026-11", "2026-11-10"],
      ]);
    });

    it("7. mensal dia 31: 31/01 → 28/02 → 31/03 (âncora preservada)", async () => {
      const rule = await create(
        { startDate: "2027-01-31" },
        { now: at("2027-01-10T15:00:00Z") },
      );
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2027-01", "2027-01-31"],
        ["2027-02", "2027-02-28"],
        ["2027-03", "2027-03-31"],
      ]);
      // A sync seguinte (abril) continua do dia 31 da âncora — não do 28.
      const tenant = await office();
      const later = await create(
        { startDate: "2027-01-31" },
        { now: at("2027-01-10T15:00:00Z"), tenantId: tenant },
      );
      await sync(tenant, at("2027-03-10T15:00:00Z"));
      expect(schedule(await rowsOf(later.id)).slice(-2)).toEqual([
        ["2027-04", "2027-04-30"],
        ["2027-05", "2027-05-31"],
      ]);
    });

    it("8. fevereiro bissexto: 31/01/2028 → 29/02/2028 → 31/03/2028", async () => {
      const rule = await create(
        { startDate: "2028-01-31" },
        { now: at("2028-01-05T15:00:00Z") },
      );
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2028-01", "2028-01-31"],
        ["2028-02", "2028-02-29"],
        ["2028-03", "2028-03-31"],
      ]);
    });

    it("9. semanal: uma ocorrência por semana ISO até M+2; virada 2026-W53 → 2027-W01 sem período repetido", async () => {
      const rule = await create({
        frequency: "WEEKLY",
        startDate: "2026-09-14",
      });
      const rows = await rowsOf(rule.id);
      expect(rule.dueDay).toBeNull();
      expect(rows).toHaveLength(12);
      expect(rows[0].recurrencePeriod).toBe("2026-W38");
      expect(dateOnlyKey(rows.at(-1)!.dueDate)).toBe("2026-11-30");

      const yearTurn = await create(
        { frequency: "WEEKLY", startDate: "2026-12-17" },
        { now: at("2026-12-20T15:00:00Z") },
      );
      const periods = (await rowsOf(yearTurn.id)).map(
        (row) => row.recurrencePeriod,
      );
      expect(periods.slice(0, 5)).toEqual([
        "2026-W51",
        "2026-W52",
        "2026-W53",
        "2027-W01",
        "2027-W02",
      ]);
      expect(new Set(periods).size).toBe(periods.length);
    });

    it("10. anual em 29/02/2028: 29/02/2028, depois 28/02/2029 (último dia válido)", async () => {
      const tenant = await office();
      const rule = await create(
        { frequency: "YEARLY", startDate: "2028-02-29" },
        { now: at("2028-01-10T15:00:00Z"), tenantId: tenant },
      );
      expect(schedule(await rowsOf(rule.id))).toEqual([["2028", "2028-02-29"]]);
      await sync(tenant, at("2029-01-15T15:00:00Z"));
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2028", "2028-02-29"],
        ["2029", "2029-02-28"],
      ]);
    });

    it("11. interval 2 (bimestral): setembro e novembro, outubro pulado", async () => {
      const rule = await create({ startDate: "2026-09-30", interval: 2 });
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-09", "2026-09-30"],
        ["2026-11", "2026-11-30"],
      ]);
    });

    it("validações de criação: tenant inexistente, usuário fora do escritório ou inativo", async () => {
      await expect(
        create({}, { tenantId: "nao-existe" }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(create({}, { actorId: outsider })).rejects.toMatchObject({
        status: 403,
      });
      await expect(create({}, { actorId: inactiveA })).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        createFinancialRecurrence(
          db,
          {
            tenantId: tenantA,
            actorId: userA,
            data: { ...OPENAI, type: "receita" } as never,
          },
          { now: NOW, horizonMonths: LEGACY_HORIZON },
        ),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("29. rollback: se a geração falhar, a regra não fica criada", async () => {
      const description = `Rollback F2 ${suffix}`;
      const bind = <T extends object>(target: T, key: PropertyKey) => {
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      };
      // Mesmo banco; só o INSERT das ocorrências falha dentro da transação.
      const failing = new Proxy(db, {
        get(target, key) {
          if (key !== "$transaction") return bind(target, key);
          return (
            fn: (tx: Prisma.TransactionClient) => Promise<unknown>,
            options?: { maxWait?: number; timeout?: number },
          ) =>
            target.$transaction(
              (tx) =>
                fn(
                  new Proxy(tx, {
                    get(t, k) {
                      if (k !== "financialEntry") return bind(t, k);
                      return new Proxy(t.financialEntry, {
                        get(delegate, method) {
                          if (method === "createMany") {
                            return async () => {
                              throw new Error("falha simulada na geração");
                            };
                          }
                          return bind(delegate, method);
                        },
                      });
                    },
                  }),
                ),
              options,
            );
        },
      }) as PrismaClient;

      await expect(
        createFinancialRecurrence(
          failing,
          {
            tenantId: tenantA,
            actorId: userA,
            data: createRecurrenceSchema.parse({ ...OPENAI, description }),
          },
          { now: NOW, horizonMonths: LEGACY_HORIZON },
        ),
      ).rejects.toThrow("falha simulada na geração");
      expect(
        await db.financialRecurrence.count({ where: { description } }),
      ).toBe(0);
      expect(await db.financialEntry.count({ where: { description } })).toBe(0);
    });

    it("compõe a transação do chamador (TransactionClient) — e desfaz junto", async () => {
      const description = `Composta F2 ${suffix}`;
      await expect(
        db.$transaction(
          async (tx) => {
            const rule = await createFinancialRecurrence(
              tx,
              {
                tenantId: tenantA,
                actorId: userA,
                data: createRecurrenceSchema.parse({ ...OPENAI, description }),
              },
              { now: NOW, horizonMonths: LEGACY_HORIZON },
            );
            expect(
              await tx.financialEntry.count({
                where: { recurrenceId: rule.id },
              }),
            ).toBe(3);
            throw new Error("desfaz a transação externa");
          },
          { timeout: 30_000 },
        ),
      ).rejects.toThrow("desfaz a transação externa");
      expect(
        await db.financialRecurrence.count({ where: { description } }),
      ).toBe(0);
    });

    /* --------------------------- idempotência ---------------------------- */

    it("3. duas syncs seguidas: a segunda não cria nada", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      expect(await sync(tenant)).toEqual({ recurrences: 1, created: 0 });
      expect(await sync(tenant)).toEqual({ recurrences: 1, created: 0 });
      expect(await rowsOf(rule.id)).toHaveLength(3);
      // virou o mês: só o período novo entra
      expect(await sync(tenant, at("2026-10-05T15:00:00Z"))).toEqual({
        recurrences: 1,
        created: 1,
      });
      expect(await sync(tenant, at("2026-10-05T15:00:00Z"))).toEqual({
        recurrences: 1,
        created: 0,
      });
      expect((await rowsOf(rule.id)).map((r) => r.recurrencePeriod)).toEqual([
        "2026-09",
        "2026-10",
        "2026-11",
        "2026-12",
      ]);
    });

    it("UNIQUE (recurrenceId, recurrencePeriod) é a garantia: INSERT direto duplicado → P2002", async () => {
      const rule = await create({ description: `Unique ${suffix}` });
      const [first] = await rowsOf(rule.id);
      await expect(
        db.financialEntry.create({
          data: {
            tenantId: tenantA,
            type: "despesa",
            description: "duplicata",
            amount: 1,
            dueDate: first.dueDate,
            recurrenceId: rule.id,
            recurrencePeriod: first.recurrencePeriod,
          },
        }),
      ).rejects.toMatchObject({ code: "P2002" });
    });

    it("4. duas syncs concorrentes (determinístico): a 2ª espera o lock da 1ª e não duplica — sem P2002, sem transação abortada", async () => {
      const tenant = await office();
      const rule = await create(
        { startDate: "2026-07-10" },
        { now: at("2026-07-10T15:00:00Z"), tenantId: tenant },
      );
      expect(await rowsOf(rule.id)).toHaveLength(3); // jul, ago, set

      let second: Promise<RecurrenceSyncResult> | undefined;
      const first = await db.$transaction(
        async (tx) => {
          // 1ª sync: insere out/nov e segura o lock da regra (sem commit).
          const result = await sync(tenant, NOW, tx);
          second = sync(tenant, NOW);
          await waitForLockWaiter(db);
          return result;
        },
        { timeout: 60_000, maxWait: 10_000 },
      );
      const secondResult = await second!;
      expect(first).toEqual({ recurrences: 1, created: 2 });
      expect(secondResult).toEqual({ recurrences: 1, created: 0 });
      const periods = (await rowsOf(rule.id)).map((r) => r.recurrencePeriod);
      expect(periods).toEqual([
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
      ]);
    });

    it("4b. Promise.all de duas syncs: uma ocorrência por período", async () => {
      const tenant = await office();
      const rules = await Promise.all([
        create({ description: "Hospedagem" }, { tenantId: tenant }),
        create(
          { description: "Contador", startDate: "2026-09-05" },
          { tenantId: tenant },
        ),
      ]);
      const later = at("2026-11-02T15:00:00Z"); // horizonte: janeiro/2027
      const results = await Promise.all([
        sync(tenant, later),
        sync(tenant, later),
      ]);
      expect(results.map((r) => r.created).sort()).toEqual([0, 4]);
      for (const rule of rules) {
        const periods = (await rowsOf(rule.id)).map((r) => r.recurrencePeriod);
        expect(periods).toEqual([
          "2026-09",
          "2026-10",
          "2026-11",
          "2026-12",
          "2027-01",
        ]);
      }
    });

    it("5. o mesmo período em regras diferentes é permitido", async () => {
      const [openai, hosting] = await Promise.all([
        create({ description: `OpenAI ${suffix}` }),
        create({ description: `Hospedagem ${suffix}`, amount: 50 }),
      ]);
      expect(byPeriod(await rowsOf(openai.id), "2026-09")).toBeTruthy();
      expect(byPeriod(await rowsOf(hosting.id), "2026-09")).toBeTruthy();
    });

    it("6. lançamentos antigos (recurrenceId nulo) continuam independentes e intocados", async () => {
      const tenant = await office();
      const legacyData = {
        tenantId: tenant,
        type: "despesa",
        description: "Aluguel avulso",
        amount: 2000,
        dueDate: at("2026-10-05T15:00:00Z"),
      };
      // dois iguais: NULL não colide no UNIQUE
      const legacy = [
        await db.financialEntry.create({ data: legacyData }),
        await db.financialEntry.create({ data: legacyData }),
      ];
      await create({}, { tenantId: tenant });
      await sync(tenant, at("2026-12-05T15:00:00Z"));
      const after = await db.financialEntry.findMany({
        where: { id: { in: legacy.map((e) => e.id) } },
        orderBy: { id: "asc" },
      });
      expect(after).toEqual(legacy);
      for (const row of after) {
        expect(row.recurrenceId).toBeNull();
        expect(row.recurrencePeriod).toBeNull();
        expect(row.cancelSource).toBeNull();
      }
    });

    /* ------------------------------ tenant ------------------------------- */

    it("12. tenant A não vê nem altera a regra do tenant B", async () => {
      const ruleB = await create(
        { description: `Telefone B ${suffix}` },
        { tenantId: tenantB, actorId: userB },
      );
      const rowsB = await rowsOf(ruleB.id);
      expect(rowsB.every((row) => row.tenantId === tenantB)).toBe(true);

      expect(await getFinancialRecurrence(db, tenantA, ruleB.id)).toBeNull();
      expect(
        (await listFinancialRecurrences(db, tenantA)).map((r) => r.id),
      ).not.toContain(ruleB.id);
      const crossTenant = [
        () => update(ruleB.id, { amount: 1 }),
        () => pause(ruleB.id),
        () => resume(ruleB.id),
        () => end(ruleB.id),
        () =>
          deleteFinancialRecurrence(db, {
            tenantId: tenantA,
            id: ruleB.id,
            actorId: userA,
          }),
      ];
      for (const attempt of crossTenant) {
        await expect(attempt()).rejects.toMatchObject({ status: 404 });
      }
      // sync do tenant A não gera nada na regra de B
      await sync(tenantA, at("2026-10-05T15:00:00Z"));
      expect(await rowsOf(ruleB.id)).toHaveLength(3);
      expect(
        (await getFinancialRecurrence(db, tenantB, ruleB.id))?.status,
      ).toBe("ATIVA");
    });

    /* ------------------------------- pausa ------------------------------- */

    it("13/14/15. pausar cancela as futuras não pagas (sem excluir), mantém a atual e a paga; pausada não gera", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const before = await rowsOf(rule.id);
      // outubro já foi pago antecipadamente — nunca é cancelado
      await db.financialEntry.update({
        where: { id: byPeriod(before, "2026-10").id },
        data: { paidAt: at("2026-09-14T15:00:00Z"), paidAmount: 100 },
      });

      const paused = await pause(rule.id, NOW, tenant);
      expect(paused.status).toBe("PAUSADA");
      expect(paused.pausedAt).toBe(NOW.toISOString());

      const rows = await rowsOf(rule.id);
      expect(rows).toHaveLength(3); // nada excluído
      expect(byPeriod(rows, "2026-09")).toMatchObject({
        canceledAt: null,
        cancelSource: null,
      });
      expect(byPeriod(rows, "2026-10")).toMatchObject({
        canceledAt: null,
        cancelSource: null,
      });
      expect(byPeriod(rows, "2026-10").paidAt).not.toBeNull();
      expect(byPeriod(rows, "2026-11")).toMatchObject({
        canceledAt: NOW,
        cancelReason: "Recorrência pausada",
        cancelSource: "RECURRENCE_PAUSE",
      });

      expect(await sync(tenant, at("2026-12-10T15:00:00Z"))).toEqual({
        recurrences: 0,
        created: 0,
      });
      expect(await rowsOf(rule.id)).toHaveLength(3);
      await expect(pause(rule.id, NOW, tenant)).rejects.toMatchObject({
        status: 409,
      });
    });

    it("15b. sync concorrente com a pausa: espera o lock e não gera na regra recém-pausada", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const later = at("2026-10-05T15:00:00Z");
      let syncing: Promise<RecurrenceSyncResult> | undefined;
      await db.$transaction(
        async (tx) => {
          await pauseFinancialRecurrence(
            tx,
            { tenantId: tenant, id: rule.id, actorId: userA },
            { now: later },
          );
          syncing = sync(tenant, later);
          await waitForLockWaiter(db);
        },
        { timeout: 60_000, maxWait: 10_000 },
      );
      expect(await syncing!).toEqual({ recurrences: 0, created: 0 });
      expect((await rowsOf(rule.id)).map((r) => r.recurrencePeriod)).toEqual([
        "2026-09",
        "2026-10",
        "2026-11",
      ]);
    });

    /* ----------------------------- reativação ---------------------------- */

    it("16. reativar no mesmo mês reabre as futuras canceladas PELA PAUSA", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      await pause(rule.id, NOW, tenant);
      const resumed = await resume(rule.id, at("2026-09-16T15:00:00Z"), tenant);
      expect(resumed.status).toBe("ATIVA");
      expect(resumed.pausedAt).toBeNull();
      const rows = await rowsOf(rule.id);
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row).toMatchObject({
          canceledAt: null,
          cancelReason: null,
          cancelSource: null,
        });
      }
    });

    it("16/17. reativar meses depois: gera os futuros até M+2 e NÃO preenche os meses da pausa", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      await pause(rule.id, NOW, tenant); // nov cancelada pela pausa
      const resumed = await resume(rule.id, at("2027-03-05T15:00:00Z"), tenant);
      expect(resumed.generateFrom).toBe("2027-03-05");
      const rows = await rowsOf(rule.id);
      expect(schedule(rows)).toEqual([
        ["2026-09", "2026-09-20"],
        ["2026-10", "2026-10-20"],
        ["2026-11", "2026-11-20"],
        ["2027-03", "2027-03-20"],
        ["2027-04", "2027-04-20"],
        ["2027-05", "2027-05-20"],
      ]);
      // novembro (passado, cancelado pela pausa) continua cancelado
      expect(byPeriod(rows, "2026-11").cancelSource).toBe("RECURRENCE_PAUSE");
      // dez/jan/fev (passaram durante a pausa) não existem
      expect(
        rows.filter((r) =>
          ["2026-12", "2027-01", "2027-02"].includes(r.recurrencePeriod!),
        ),
      ).toEqual([]);
      // e uma sync posterior também não os preenche
      await sync(tenant, at("2027-03-20T15:00:00Z"));
      expect(await rowsOf(rule.id)).toHaveLength(6);
    });

    it("18. cancelamento manual (sem a marca da pausa) nunca é reaberto", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const rows = await rowsOf(rule.id);
      // Usuário cancelou outubro ANTES da pausa (updateEntry grava sem marca).
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-10").id },
        data: {
          canceledAt: at("2026-09-14T15:00:00Z"),
          cancelReason: "Recorrência pausada", // mesmo texto: não importa
          cancelSource: null,
        },
      });
      await pause(rule.id, NOW, tenant);
      await resume(rule.id, at("2026-09-16T15:00:00Z"), tenant);
      const after = await rowsOf(rule.id);
      expect(byPeriod(after, "2026-10").canceledAt).not.toBeNull();
      expect(byPeriod(after, "2026-11").canceledAt).toBeNull();
    });

    /* ----------------------------- encerramento -------------------------- */

    it("19/20. encerrar cancela as futuras não pagas, preserva histórico e impede geração; encerrada não reativa", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const rows = await rowsOf(rule.id);
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-10").id },
        data: { paidAt: at("2026-09-14T15:00:00Z"), paidAmount: 100 },
      });

      const ended = await end(rule.id, NOW, tenant);
      expect(ended).toMatchObject({
        status: "ENCERRADA",
        endedAt: NOW.toISOString(),
        endDate: "2026-09-30",
      });
      const after = await rowsOf(rule.id);
      expect(after).toHaveLength(3);
      expect(byPeriod(after, "2026-09").canceledAt).toBeNull(); // atual
      expect(byPeriod(after, "2026-10").paidAt).not.toBeNull(); // paga
      expect(byPeriod(after, "2026-11")).toMatchObject({
        canceledAt: NOW,
        cancelReason: "Recorrência encerrada",
        cancelSource: "RECURRENCE_END",
      });

      expect(await sync(tenant, at("2027-01-10T15:00:00Z"))).toEqual({
        recurrences: 0,
        created: 0,
      });
      expect(await rowsOf(rule.id)).toHaveLength(3);
      for (const attempt of [
        () => resume(rule.id, NOW, tenant),
        () => pause(rule.id, NOW, tenant),
        () => end(rule.id, NOW, tenant),
        () => update(rule.id, { amount: 1 }, { tenantId: tenant }),
      ]) {
        await expect(attempt()).rejects.toMatchObject({ status: 409 });
      }
      await expect(resume(rule.id, NOW, tenant)).rejects.toThrow(
        /Crie uma nova/,
      );
    });

    it("encerrar uma pausada: as canceladas pela pausa passam a 'encerrada'; regra que nem começou mantém endDate", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      await pause(rule.id, NOW, tenant);
      await end(rule.id, at("2026-09-20T15:00:00Z"), tenant);
      expect(byPeriod(await rowsOf(rule.id), "2026-11")).toMatchObject({
        cancelSource: "RECURRENCE_END",
        cancelReason: "Recorrência encerrada",
      });

      const future = await create(
        { startDate: "2027-06-01" },
        { tenantId: tenant },
      );
      const ended = await end(future.id, NOW, tenant);
      expect(ended.endDate).toBeNull();
      expect(ended.status).toBe("ENCERRADA");
    });

    /* ------------------------------ exclusão ----------------------------- */

    it("21. regra que nunca gerou lançamento pode ser excluída (com AuditLog)", async () => {
      const rule = await create({ startDate: "2027-06-01" });
      expect(rule.counts.total).toBe(0);
      await deleteFinancialRecurrence(db, {
        tenantId: tenantA,
        id: rule.id,
        actorId: userA,
      });
      expect(
        await db.financialRecurrence.count({ where: { id: rule.id } }),
      ).toBe(0);
      expect(
        await db.auditLog.count({
          where: {
            entityType: "FinancialRecurrence",
            entityId: String(rule.id),
            action: "DELETE",
            tenantId: tenantA,
          },
        }),
      ).toBe(1);
    });

    it("22. regra com ocorrência: 409 'Encerre a recorrência' — e a FK RESTRICT barra o DELETE direto", async () => {
      const rule = await create({ description: `Delete409 ${suffix}` });
      await expect(
        deleteFinancialRecurrence(db, {
          tenantId: tenantA,
          id: rule.id,
          actorId: userA,
        }),
      ).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining("Encerre a recorrência"),
      });
      expect(
        await db.financialRecurrence.count({ where: { id: rule.id } }),
      ).toBe(1);
      await expect(
        db.financialRecurrence.delete({ where: { id: rule.id } }),
      ).rejects.toMatchObject({ code: "P2003" });
      expect(await rowsOf(rule.id)).toHaveLength(3);
    });

    /* ------------------------------- edição ------------------------------ */

    it("25/26/27. editar valor: futuras automáticas mudam; paga, período atual e personalizada ficam", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      // dezembro também materializado (horizonte de outubro)
      await sync(tenant, at("2026-10-01T15:00:00Z"));
      const rows = await rowsOf(rule.id);
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-10").id },
        data: { paidAt: at("2026-09-14T15:00:00Z"), paidAmount: 100 },
      });
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-11").id },
        data: { amount: 150, notes: "negociado" }, // personalizada
      });

      const edited = await update(
        rule.id,
        { amount: 120, description: "OpenAI Plus" },
        { tenantId: tenant },
      );
      expect(edited.amount).toBe(120);
      const after = await rowsOf(rule.id);
      const view = (period: string) => {
        const row = byPeriod(after, period);
        return [Number(row.amount), row.description, row.notes];
      };
      expect(view("2026-09")).toEqual([100, "OpenAI", "Plano mensal"]); // atual
      expect(view("2026-10")).toEqual([100, "OpenAI", "Plano mensal"]); // paga
      expect(view("2026-11")).toEqual([150, "OpenAI Plus", "negociado"]); // valor personalizado preservado; descrição propaga
      expect(view("2026-12")).toEqual([120, "OpenAI Plus", "Plano mensal"]); // automática

      // próximas gerações usam o valor novo
      await sync(tenant, at("2026-11-01T15:00:00Z"));
      expect(view("2026-12")).toEqual([120, "OpenAI Plus", "Plano mensal"]);
      const jan = byPeriod(await rowsOf(rule.id), "2027-01");
      expect([Number(jan.amount), jan.description]).toEqual([
        120,
        "OpenAI Plus",
      ]);
    });

    it("editar não toca cancelada manualmente; null limpa forma de pagamento nas futuras", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const rows = await rowsOf(rule.id);
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-11").id },
        data: { canceledAt: NOW, cancelReason: "dispensado" },
      });
      await update(
        rule.id,
        { amount: 130, paymentMethod: null },
        { tenantId: tenant },
      );
      const after = await rowsOf(rule.id);
      expect(Number(byPeriod(after, "2026-11").amount)).toBe(100);
      expect(byPeriod(after, "2026-11").paymentMethod).toBe("cartao");
      expect(Number(byPeriod(after, "2026-10").amount)).toBe(130);
      expect(byPeriod(after, "2026-10").paymentMethod).toBeNull();
    });

    it("26. dia de vencimento 20 → 25: futuras automáticas mudam de dia, sem mudar o período", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      const rows = await rowsOf(rule.id);
      // novembro com vencimento personalizado (22) — preservado
      await db.financialEntry.update({
        where: { id: byPeriod(rows, "2026-11").id },
        data: { dueDate: at("2026-11-22T15:00:00Z") },
      });
      const edited = await update(
        rule.id,
        { dueDay: 25 },
        { tenantId: tenant },
      );
      expect(edited.dueDay).toBe(25);
      expect(edited.startDate).toBe("2026-09-20"); // âncora não muda
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-09", "2026-09-20"], // período atual: não muda
        ["2026-10", "2026-10-25"],
        ["2026-11", "2026-11-22"],
      ]);
      await sync(tenant, at("2026-12-05T15:00:00Z"));
      expect(schedule(await rowsOf(rule.id)).slice(3)).toEqual([
        ["2026-12", "2026-12-25"],
        ["2027-01", "2027-01-25"],
        ["2027-02", "2027-02-25"],
      ]);

      const weekly = await create(
        { frequency: "WEEKLY", startDate: "2026-09-14" },
        { tenantId: tenant },
      );
      await expect(
        update(weekly.id, { dueDay: 3 }, { tenantId: tenant }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("F3.1 — criação: início 25/10, dia 5 → 1º lançamento em 05/11 (nunca antes do início)", async () => {
      const tenant = await office();
      const rule = await create(
        { startDate: "2026-10-25", dueDay: 5 },
        { tenantId: tenant, now: at("2026-10-01T15:00:00Z") },
      );
      expect(rule.dueDay).toBe(5);
      expect(rule.startDate).toBe("2026-10-25");
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-11", "2026-11-05"],
        ["2026-12", "2026-12-05"],
      ]);
      // sincronizações seguintes continuam a sequência, sem voltar a outubro
      await sync(tenant, at("2026-11-02T15:00:00Z"));
      await sync(tenant, at("2026-11-02T15:00:00Z"));
      const rows = await rowsOf(rule.id);
      expect(schedule(rows)).toEqual([
        ["2026-11", "2026-11-05"],
        ["2026-12", "2026-12-05"],
        ["2027-01", "2027-01-05"],
      ]);
      expect(rows.every((r) => dateOnlyKey(r.dueDate)! >= "2026-10-25")).toBe(
        true,
      );
    });

    it("F3.1 — editar o dia não move o lançamento do período do início para antes do início", async () => {
      const tenant = await office();
      // criada em 15/09 com início 25/11: novembro (futuro) já lançado em 25/11
      const rule = await create(
        { startDate: "2026-11-25" },
        { tenantId: tenant },
      );
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-11", "2026-11-25"],
      ]);
      await update(rule.id, { dueDay: 5 }, { tenantId: tenant });
      // 05/11 seria antes do início: o vencimento válido é mantido
      expect(schedule(await rowsOf(rule.id))).toEqual([
        ["2026-11", "2026-11-25"],
      ]);
      await sync(tenant, at("2026-10-05T15:00:00Z"));
      const rows = await rowsOf(rule.id);
      expect(schedule(rows)).toEqual([
        ["2026-11", "2026-11-25"],
        ["2026-12", "2026-12-05"], // segue o dia novo
      ]);
      expect(rows.every((r) => dateOnlyKey(r.dueDate)! >= "2026-11-25")).toBe(
        true,
      );
      const [log] = await db.auditLog.findMany({
        where: {
          entityType: "FinancialRecurrence",
          entityId: String(rule.id),
          action: "UPDATE",
        },
      });
      expect(log.changes).toMatchObject({
        propagated: { dueDay: 0, dueDayKeptBeforeStart: 1 },
      });
    });

    it("28. frequência/intervalo/início não mudam depois da primeira ocorrência; sem ocorrência, podem", async () => {
      const rule = await create({ description: `Estrutura ${suffix}` });
      for (const patch of [
        { frequency: "WEEKLY" },
        { interval: 2 },
        { startDate: "2026-10-01" },
      ] as RecurrenceUpdateInput[]) {
        await expect(update(rule.id, patch)).rejects.toMatchObject({
          status: 409,
          message: expect.stringContaining("Encerre a recorrência"),
        });
      }
      // mesmo valor não é mudança estrutural
      await expect(
        update(rule.id, { frequency: "MONTHLY", notes: "ok" }),
      ).resolves.toMatchObject({ notes: "ok" });

      const tenant = await office();
      const notStarted = await create(
        { startDate: "2027-06-01" },
        { tenantId: tenant },
      );
      const changed = await update(
        notStarted.id,
        { frequency: "WEEKLY", startDate: "2026-10-05" },
        { tenantId: tenant },
      );
      expect(changed).toMatchObject({
        frequency: "WEEKLY",
        startDate: "2026-10-05",
        dueDay: null,
        generateFrom: "2026-10-05",
        counts: { total: 9 },
      });
    });

    /* ------------------------------ auditoria ---------------------------- */

    it("30. AuditLog: CREATE, UPDATE, PAUSE, RESUME, END com tenant e ator; sync não gera ruído", async () => {
      const tenant = await office();
      const rule = await create({}, { tenantId: tenant });
      await update(rule.id, { amount: 110 }, { tenantId: tenant });
      await pause(rule.id, NOW, tenant);
      await resume(rule.id, at("2026-09-16T15:00:00Z"), tenant);
      const auditBeforeSync = await db.auditLog.count({
        where: { tenantId: tenant },
      });
      await sync(tenant, at("2026-10-05T15:00:00Z"));
      expect(await db.auditLog.count({ where: { tenantId: tenant } })).toBe(
        auditBeforeSync,
      );
      await end(rule.id, at("2026-10-06T15:00:00Z"), tenant);

      const logs = await db.auditLog.findMany({
        where: { entityType: "FinancialRecurrence", entityId: String(rule.id) },
        orderBy: { id: "asc" },
      });
      expect(logs.map((log) => log.action)).toEqual([
        "CREATE",
        "UPDATE",
        "PAUSE",
        "RESUME",
        "END",
      ]);
      for (const log of logs) {
        expect(log.tenantId).toBe(tenant);
        expect(log.actorId).toBe(userA);
      }
      expect(logs[0].changes).toMatchObject({
        description: "OpenAI",
        amount: 100,
        generated: 3,
      });
      expect(logs[1].changes).toMatchObject({
        changes: { amount: { from: 100, to: 110 } },
        propagated: { amount: 2 },
      });
      expect(logs[2].changes).toMatchObject({ canceledOccurrences: 2 });
      expect(logs[3].changes).toMatchObject({ reopenedOccurrences: 2 });
    });

    /* --------------------------- banco (CHECKs) -------------------------- */

    it("CHECKs do banco: só despesa, frequência válida, interval >= 1, marca de cancelamento coerente", async () => {
      const base = {
        tenantId: tenantA,
        description: "direto",
        amount: 1,
        category: "outros",
        frequency: "MONTHLY",
        interval: 1,
        startDate: at("2026-09-20T15:00:00Z"),
        dueDay: 20,
        generateFrom: at("2026-09-20T15:00:00Z"),
      };
      for (const data of [
        { ...base, type: "receita" },
        { ...base, frequency: "DAILY" },
        { ...base, interval: 0 },
        { ...base, status: "ARQUIVADA" },
        { ...base, frequency: "WEEKLY" }, // semanal com dueDay
        { ...base, status: "ENCERRADA" }, // sem endedAt
      ]) {
        await expect(db.financialRecurrence.create({ data })).rejects.toThrow();
      }
      await expect(
        db.financialEntry.create({
          data: {
            tenantId: tenantA,
            type: "despesa",
            description: "marca sem cancelamento",
            amount: 1,
            dueDate: NOW,
            cancelSource: "RECURRENCE_PAUSE",
          },
        }),
      ).rejects.toThrow(/FinancialEntry_cancelSource_structure_check/);
    });

    it("CHECK de valores de cancelSource: PAUSE e END aceitos, NULL permitido, texto arbitrário recusado", async () => {
      const rule = await create({ description: `cancelSource ${suffix}` });
      const [entry] = await rowsOf(rule.id);
      // Ocorrência cancelada e vinculada: a regra estrutural é satisfeita,
      // então só o CHECK de valores decide.
      const setSource = (cancelSource: string | null) =>
        db.financialEntry.update({
          where: { id: entry.id },
          data: { canceledAt: NOW, cancelReason: "teste", cancelSource },
        });

      await expect(setSource("RECURRENCE_PAUSE")).resolves.toMatchObject({
        cancelSource: "RECURRENCE_PAUSE",
      });
      await expect(setSource("RECURRENCE_END")).resolves.toMatchObject({
        cancelSource: "RECURRENCE_END",
      });
      await expect(setSource(null)).resolves.toMatchObject({
        cancelSource: null,
      });
      for (const arbitrary of [
        "MANUAL",
        "recurrence_pause",
        "Recorrência pausada",
        "",
      ]) {
        await expect(setSource(arbitrary)).rejects.toThrow(
          /FinancialEntry_cancelSource_values_check/,
        );
      }
      // nada gravado pelas tentativas recusadas
      expect(
        (await db.financialEntry.findUnique({ where: { id: entry.id } }))
          ?.cancelSource,
      ).toBeNull();
      // NULL continua permitido também em lançamento comum (sem recorrência)
      await expect(
        db.financialEntry.create({
          data: {
            tenantId: tenantA,
            type: "despesa",
            description: `avulso sem marca ${suffix}`,
            amount: 1,
            dueDate: NOW,
            cancelSource: null,
          },
        }),
      ).resolves.toMatchObject({ cancelSource: null });
    });
  },
);

/** Espera até haver um backend deste banco bloqueado esperando lock. */
async function waitForLockWaiter(db: PrismaClient): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const [row] = await db.$queryRaw<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database()
        AND wait_event_type = 'Lock'
        AND query LIKE '%FinancialRecurrence%FOR UPDATE%'`;
    if (row.waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("nenhuma transação ficou esperando o lock");
}
