/**
 * Item 18 — "esta e as próximas" (`fromPeriod`) e item 20 — competência da
 * recorrência. Transação falsa em memória: o `where` dos updateMany é
 * avaliado de verdade (inclusive o "só onde ainda tem o valor ANTIGO") e
 * qualquer exclusão falha o teste.
 */
import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn(async () => undefined) }));

const { updateFinancialRecurrence } = await import("./repository");
const { recordAudit } = await import("@/lib/audit");

const NOW = new Date("2026-10-08T15:00:00.000Z"); // 08/10/2026 12:00 em SP
const day = (key: string) => new Date(`${key}T00:00:00.000Z`);

interface Row {
  id: number;
  recurrenceId: number;
  tenantId: string;
  recurrencePeriod: string;
  description: string;
  amount: Prisma.Decimal;
  category: string;
  paymentMethod: string | null;
  notes: string | null;
  dueDate: Date;
  paidAt: Date | null;
  paidAmount: Prisma.Decimal | null;
  canceledAt: Date | null;
  cancelReason: string | null;
  cancelSource: string | null;
  competenceMonth: Date | null;
}

function adobeRule() {
  return {
    id: 7,
    tenantId: "t1",
    type: "despesa",
    description: "Adobe",
    amount: new Prisma.Decimal(60),
    category: "softwares_sistemas",
    paymentMethod: "cartao",
    notes: null,
    frequency: "MONTHLY",
    interval: 1,
    startDate: day("2026-09-10"),
    endDate: null,
    dueDay: 10,
    generateFrom: day("2026-09-10"),
    competenceOffsetMonths: 0,
    status: "ATIVA",
    pausedAt: null,
    endedAt: null,
    lastGeneratedAt: null,
    createdById: 1,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function occurrence(id: number, period: string, extra: Partial<Row> = {}): Row {
  return {
    id,
    recurrenceId: 7,
    tenantId: "t1",
    recurrencePeriod: period,
    description: "Adobe",
    amount: new Prisma.Decimal(60),
    category: "softwares_sistemas",
    paymentMethod: "cartao",
    notes: null,
    dueDate: day(`${period}-10`),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    cancelReason: null,
    cancelSource: null,
    competenceMonth: null,
    ...extra,
  };
}

/** set/2026 pago; out (mês atual), nov e dez em aberto; dez com valor
 * personalizado no lançamento (65). */
function seed(): Row[] {
  return [
    occurrence(301, "2026-09", {
      paidAt: day("2026-09-10"),
      paidAmount: new Prisma.Decimal(60),
    }),
    occurrence(302, "2026-10"),
    occurrence(303, "2026-11"),
    occurrence(304, "2026-12", { amount: new Prisma.Decimal(65) }),
  ];
}

function same(stored: unknown, expected: unknown): boolean {
  if (expected === null) return stored === null;
  if (expected instanceof Prisma.Decimal) {
    return stored instanceof Prisma.Decimal && stored.equals(expected);
  }
  if (expected instanceof Date) {
    return stored instanceof Date && stored.getTime() === expected.getTime();
  }
  if (typeof expected === "object" && expected && "in" in expected) {
    return (expected as { in: unknown[] }).in.includes(stored);
  }
  return stored === expected;
}

function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, expected]) =>
    key === "OR"
      ? (expected as Record<string, unknown>[]).some((option) =>
          matches(row, option),
        )
      : same(row[key as keyof Row], expected),
  );
}

function fakeTx(rows: Row[]) {
  let rule = adobeRule();
  const forbidden = (name: string) =>
    vi.fn(() => {
      throw new Error(`edição chamou financialEntry.${name}`);
    });
  return {
    rows,
    tx: {
      $queryRaw: vi.fn(async () => [{ id: rule.id }]),
      financialRecurrence: {
        findUniqueOrThrow: vi.fn(async () => rule),
        findFirst: vi.fn(async () => rule),
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          rule = { ...rule, ...data } as typeof rule;
          return rule;
        }),
      },
      financialEntry: {
        findMany: vi.fn(async () =>
          [...rows].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()),
        ),
        updateMany: vi.fn(
          async ({
            where,
            data,
          }: {
            where: Record<string, unknown>;
            data: Record<string, unknown>;
          }) => {
            let count = 0;
            for (const row of rows) {
              if (!matches(row, where)) continue;
              for (const [key, value] of Object.entries(data)) {
                (row as unknown as Record<string, unknown>)[key] =
                  key === "amount" && typeof value === "number"
                    ? new Prisma.Decimal(value)
                    : value;
              }
              count += 1;
            }
            return { count };
          },
        ),
        delete: forbidden("delete"),
        deleteMany: forbidden("deleteMany"),
        create: forbidden("create"),
        createMany: forbidden("createMany"),
      },
    },
  };
}

const amountOf = (rows: Row[], id: number) =>
  rows.find((row) => row.id === id)!.amount.toNumber();
const competenceOf = (rows: Row[], id: number) =>
  rows.find((row) => row.id === id)!.competenceMonth?.toISOString() ?? null;

function update(tx: unknown, data: Record<string, unknown>) {
  return updateFinancialRecurrence(
    tx as never,
    { tenantId: "t1", id: 7, actorId: 1, data: data as never },
    { now: NOW },
  );
}

describe('item 18 — "esta e as próximas" (fromPeriod)', () => {
  it("a partir do mês atual: out e nov 60 → 71; dez personalizado e set pago não mudam", async () => {
    const fake = fakeTx(seed());
    await update(fake.tx, { amount: 71, fromPeriod: "10-2026" });
    expect(amountOf(fake.rows, 301)).toBe(60);
    expect(amountOf(fake.rows, 302)).toBe(71);
    expect(amountOf(fake.rows, 303)).toBe(71);
    expect(amountOf(fake.rows, 304)).toBe(65);
    expect(fake.tx.financialRecurrence.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ amount: 71 }),
      }),
    );
    expect(recordAudit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        changes: expect.objectContaining({
          applyTo: "from:2026-10",
          propagated: { amount: 2 },
        }),
      }),
      expect.anything(),
    );
  });

  it("a partir de nov: o mês atual (out) fica como está", async () => {
    const fake = fakeTx(seed());
    await update(fake.tx, { amount: 71, fromPeriod: "11-2026" });
    expect(amountOf(fake.rows, 302)).toBe(60);
    expect(amountOf(fake.rows, 303)).toBe(71);
  });

  it("mês passado é recusado (400) sem escrever nada", async () => {
    const fake = fakeTx(seed());
    await expect(
      update(fake.tx, { amount: 71, fromPeriod: "09-2026" }),
    ).rejects.toMatchObject({
      status: 400,
      message:
        '"Esta e as próximas" vale a partir do mês atual — meses anteriores não mudam.',
    });
    expect(fake.tx.financialEntry.updateMany).not.toHaveBeenCalled();
    expect(fake.tx.financialRecurrence.update).not.toHaveBeenCalled();
  });
});

describe("item 20 — competência da recorrência (pró-labore: mês anterior)", () => {
  it("offset -1 a partir de nov: nov → competência out, dez → nov; out e set intactos", async () => {
    const fake = fakeTx(seed());
    await update(fake.tx, {
      competenceOffsetMonths: -1,
      fromPeriod: "11-2026",
    });
    expect(competenceOf(fake.rows, 301)).toBeNull();
    expect(competenceOf(fake.rows, 302)).toBeNull();
    expect(competenceOf(fake.rows, 303)).toBe("2026-10-01T00:00:00.000Z");
    expect(competenceOf(fake.rows, 304)).toBe("2026-11-01T00:00:00.000Z");
  });

  it("competência editada à mão no lançamento é preservada", async () => {
    const rows = seed();
    rows[2].competenceMonth = day("2026-08-01");
    const fake = fakeTx(rows);
    await update(fake.tx, { competenceOffsetMonths: -1 });
    expect(competenceOf(fake.rows, 303)).toBe("2026-08-01T00:00:00.000Z");
    expect(competenceOf(fake.rows, 304)).toBe("2026-11-01T00:00:00.000Z");
  });
});
