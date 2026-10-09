/**
 * Item 17 — o gerador de recorrências só INSERE: nunca apaga, cancela nem
 * altera lançamento existente, e não manda para o INSERT período que já
 * existe (o ON CONFLICT DO NOTHING queimaria um id da sequência por linha —
 * a origem das lacunas 297–299, 310–312, …).
 */
import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { syncFinancialRecurrences } = await import("./repository");

const NOW = new Date("2026-10-08T19:50:00.000Z"); // 08/10/2026 16:50 em SP

interface StoredEntry {
  id: number;
  recurrenceId: number;
  recurrencePeriod: string;
  canceledAt: Date | null;
}

function rule(id: number) {
  return {
    id,
    tenantId: "t1",
    type: "despesa",
    description: `Regra ${id}`,
    amount: new Prisma.Decimal(60),
    category: "softwares_sistemas",
    paymentMethod: null,
    notes: null,
    frequency: "MONTHLY",
    interval: 1,
    startDate: new Date("2026-08-10T00:00:00.000Z"),
    endDate: null,
    dueDay: 10,
    generateFrom: new Date("2026-10-08T00:00:00.000Z"),
    status: "ATIVA",
    pausedAt: null,
    endedAt: null,
    lastGeneratedAt: null,
    createdById: 1,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

const periods = (from: string, count: number) =>
  Array.from({ length: count }, (_, index) => {
    const [year, month] = from.split("-").map(Number);
    const total = year * 12 + (month - 1) + index;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
  });

/** Cliente falso: guarda os lançamentos em memória e FALHA em qualquer
 * operação de escrita que não seja o INSERT das ocorrências. */
function fakeDb(rules: ReturnType<typeof rule>[], stored: StoredEntry[]) {
  let nextId = 297;
  const inserted: string[][] = [];
  const forbidden = (name: string) =>
    vi.fn(() => {
      throw new Error(`gerador chamou financialEntry.${name}`);
    });
  const db = {
    $queryRaw: vi.fn(async () => rules.map((item) => ({ id: item.id }))),
    financialRecurrence: {
      findMany: vi.fn(async () => rules),
      update: vi.fn(async () => ({})),
    },
    financialEntry: {
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { recurrenceId: number; recurrencePeriod: { in: string[] } };
        }) =>
          stored
            .filter(
              (row) =>
                row.recurrenceId === where.recurrenceId &&
                where.recurrencePeriod.in.includes(row.recurrencePeriod),
            )
            .map((row) => ({ recurrencePeriod: row.recurrencePeriod })),
      ),
      createMany: vi.fn(
        async ({
          data,
        }: {
          data: { recurrenceId: number; recurrencePeriod: string }[];
        }) => {
          inserted.push(data.map((row) => row.recurrencePeriod));
          let count = 0;
          for (const row of data) {
            const id = nextId++;
            const exists = stored.some(
              (item) =>
                item.recurrenceId === row.recurrenceId &&
                item.recurrencePeriod === row.recurrencePeriod,
            );
            if (exists) continue;
            stored.push({ ...row, id, canceledAt: null });
            count += 1;
          }
          return { count };
        },
      ),
      delete: forbidden("delete"),
      deleteMany: forbidden("deleteMany"),
      update: forbidden("update"),
      updateMany: forbidden("updateMany"),
      upsert: forbidden("upsert"),
    },
  };
  return { db, inserted, stored, lastId: () => nextId - 1 };
}

function seed(ruleIds: number[], months: string[]): StoredEntry[] {
  let id = 100;
  return ruleIds.flatMap((recurrenceId) =>
    months.map((recurrencePeriod) => ({
      id: id++,
      recurrenceId,
      recurrencePeriod,
      canceledAt: null,
    })),
  );
}

describe("gerador de recorrências não apaga nada (item 17)", () => {
  it("horizonte padrão (M+2): em 08/10 só out–dez; o que existe não vai ao INSERT", async () => {
    const stored = seed([1], ["2026-10"]);
    const fake = fakeDb([rule(1)], stored);
    const result = await syncFinancialRecurrences(
      fake.db as never,
      { tenantId: "t1" },
      { now: NOW },
    );
    expect(result).toEqual({ recurrences: 1, created: 2 });
    expect(fake.inserted).toEqual([["2026-11", "2026-12"]]);
  });

  it("5 regras com out–dez já lançados e horizonte de 12 meses: 50 novos, nenhum id queimado", async () => {
    const ruleIds = [1, 2, 3, 4, 5];
    const stored = seed(ruleIds, periods("2026-10", 3));
    const fake = fakeDb(ruleIds.map(rule), stored);
    const result = await syncFinancialRecurrences(
      fake.db as never,
      { tenantId: "t1" },
      { now: NOW, horizonMonths: 12 },
    );
    expect(result.created).toBe(50);
    expect(fake.inserted).toHaveLength(5);
    for (const batch of fake.inserted) {
      expect(batch).toEqual(periods("2027-01", 10));
    }
    // 50 ids consumidos para 50 lançamentos: 297..346, sem lacuna.
    expect(fake.lastId()).toBe(297 + 50 - 1);
  });

  it("reduzir o horizonte (12 → 2) não apaga nem cancela o que já foi lançado", async () => {
    const ruleIds = [1, 2, 3, 4, 5];
    const stored = seed(ruleIds, periods("2026-10", 13));
    const before = stored.map((row) => ({ ...row }));
    const fake = fakeDb(ruleIds.map(rule), stored);
    const result = await syncFinancialRecurrences(
      fake.db as never,
      { tenantId: "t1" },
      { now: NOW, horizonMonths: 2 },
    );
    expect(result.created).toBe(0);
    expect(fake.db.financialEntry.createMany).not.toHaveBeenCalled();
    expect(stored).toEqual(before);
  });

  it("sincronizar de novo é idempotente: nada novo, nenhuma escrita em lançamento", async () => {
    const stored = seed([1], []);
    const fake = fakeDb([rule(1)], stored);
    await syncFinancialRecurrences(
      fake.db as never,
      { tenantId: "t1" },
      { now: NOW },
    );
    const afterFirst = stored.length;
    const again = await syncFinancialRecurrences(
      fake.db as never,
      { tenantId: "t1" },
      { now: NOW },
    );
    expect(again.created).toBe(0);
    expect(stored).toHaveLength(afterFirst);
    expect(fake.db.financialEntry.createMany).toHaveBeenCalledTimes(1);
  });
});
