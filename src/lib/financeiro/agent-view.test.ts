import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

/**
 * Visão enxuta do Financeiro (GPT do ChatGPT): paginação por página e por
 * cursor sobre um banco em memória — avalia o `where`/`orderBy`/`skip`/
 * `take` que `listEntryPage` gera de verdade —, campos sensíveis fora da
 * resposta e compatibilidade de `listEntries` (`GET /financeiro`).
 */

type Row = Record<string, unknown> & { id: number };

const db = vi.hoisted(() => ({ rows: [] as Row[] }));

function plain(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  if (value instanceof Prisma.Decimal) return value.toNumber();
  return value;
}

function matches(row: Row, where: Record<string, unknown> | undefined) {
  if (!where) return true;
  return Object.entries(where).every(([field, cond]): boolean => {
    if (field === "AND")
      return (cond as Record<string, unknown>[]).every((w) => matches(row, w));
    if (field === "OR")
      return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
    const actual = plain(row[field]);
    if (cond === null) return row[field] === null;
    if (cond instanceof Date || typeof cond !== "object")
      return actual === plain(cond);
    return Object.entries(cond as Record<string, unknown>).every(
      ([op, raw]) => {
        const expected = plain(raw) as number;
        const value = actual as number;
        if (op === "gt") return value > expected;
        if (op === "gte") return value >= expected;
        if (op === "lt") return value < expected;
        if (op === "lte") return value <= expected;
        if (op === "not")
          return raw === null ? row[field] !== null : value !== expected;
        throw new Error(`operador não simulado: ${op}`);
      },
    );
  });
}

function sortRows(rows: Row[], orderBy: Record<string, "asc" | "desc">[]) {
  return [...rows].sort((a, b) => {
    for (const clause of orderBy) {
      const [[field, dir]] = Object.entries(clause);
      const x = plain(a[field]) as number;
      const y = plain(b[field]) as number;
      if (x !== y) return (x < y ? -1 : 1) * (dir === "asc" ? 1 : -1);
    }
    return 0;
  });
}

const financialEntry = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  groupBy: vi.fn(),
  fields: { amount: "FinancialEntry.amount" },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { financialEntry } }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

const { listEntries, listEntryPage } = await import("./finance-repository");
const { toLeanEntry, toLeanList } = await import("./agent-view");
const { listEntriesQuerySchema } = await import("./validation");

const TENANT = "karine";

function entry(
  id: number,
  due: string,
  extra: Record<string, unknown> = {},
): Row {
  return {
    id,
    tenantId: TENANT,
    type: "receita",
    description: `Honorários ${id}`,
    amount: new Prisma.Decimal("1000.50"),
    dueDate: new Date(`${due}T15:00:00.000Z`),
    paidAt: null,
    paidAmount: null,
    canceledAt: null,
    cancelReason: null,
    canceledById: null,
    canceledPaidAt: null,
    canceledPaidAmount: null,
    category: "honorarios_contratuais",
    paymentMethod: null,
    notes: null,
    clientId: 7,
    processId: null,
    installmentGroupId: null,
    installmentNumber: 1,
    installmentTotal: 1,
    partnerLawyerId: null,
    partnerPayoutInstallmentId: null,
    recurrenceId: null,
    recurrencePeriod: null,
    cancelSource: null,
    createdById: 3,
    createdAt: new Date("2026-09-01T12:00:00.000Z"),
    updatedAt: new Date("2026-09-01T12:00:00.000Z"),
    client: { name: "Maria Exemplo" },
    process: null,
    ...extra,
  };
}

// Vencimentos repetidos de propósito: é o empate que duplicava/pulava.
const DATASET: Row[] = [
  entry(5, "2026-10-10"),
  entry(2, "2026-10-10"),
  entry(9, "2026-10-05"),
  entry(1, "2026-10-10"),
  entry(7, "2026-11-02"),
  entry(3, "2026-10-10"),
  entry(8, "2026-09-28"),
  entry(4, "2026-10-10", { tenantId: "outro-escritorio" }),
];
const OWN_IDS = DATASET.filter((r) => r.tenantId === TENANT).map((r) => r.id);

function query(raw: Record<string, string>) {
  return listEntriesQuerySchema.parse(raw);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.rows = DATASET;
  financialEntry.count.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) =>
      db.rows.filter((r) => matches(r, where)).length,
  );
  financialEntry.findMany.mockImplementation(
    async (args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, "asc" | "desc">[];
      skip?: number;
      take?: number;
      include?: unknown;
    }) => {
      // Só a listagem usa `include`; os agregados do resumo ficam vazios.
      if (!args.include) return [];
      const filtered = db.rows.filter((r) => matches(r, args.where));
      const sorted = sortRows(filtered, args.orderBy ?? []);
      const skip = args.skip ?? 0;
      return sorted.slice(skip, skip + (args.take ?? sorted.length));
    },
  );
});

describe("listEntryPage — paginação estável sobre dados fixos", () => {
  it("por página: percorre tudo sem duplicata nem lacuna, total constante", async () => {
    const seen: number[] = [];
    for (let page = 1; page <= 4; page += 1) {
      const result = await listEntryPage(
        query({ page: String(page), pageSize: "2" }),
        TENANT,
      );
      expect(result.total).toBe(OWN_IDS.length);
      seen.push(...result.entries.map((e) => e.id));
    }
    expect(seen).toEqual([8, 9, 1, 2, 3, 5, 7]);
  });

  it("por cursor: mesma ordem, termina com nextCursor nulo", async () => {
    const seen: number[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard += 1) {
      const result = await listEntryPage(
        query({ pageSize: "3", ...(cursor ? { cursor } : {}) }),
        TENANT,
      );
      seen.push(...result.entries.map((e) => e.id));
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual([8, 9, 1, 2, 3, 5, 7]);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("período por vencimento (inclusivo nas duas pontas)", async () => {
    const result = await listEntryPage(
      query({ from: "2026-10-05", to: "2026-10-10", pageSize: "100" }),
      TENANT,
    );
    expect(result.entries.map((e) => e.id)).toEqual([9, 1, 2, 3, 5]);
    expect(result.total).toBe(5);
  });

  it("nunca devolve lançamento de outro escritório", async () => {
    const result = await listEntryPage(query({ pageSize: "100" }), TENANT);
    expect(result.entries.map((e) => e.id)).not.toContain(4);
  });

  it("resposta vazia: lista vazia, total 0, sem cursor", async () => {
    db.rows = [];
    const result = toLeanList(
      await listEntryPage(query({ pageSize: "50" }), TENANT),
    );
    expect(result).toEqual({
      total: 0,
      page: 1,
      pageSize: 50,
      nextCursor: null,
      entries: [],
    });
  });
});

describe("toLeanEntry — só o necessário para a análise", () => {
  const SENSITIVE = [
    "notes",
    "cancelReason",
    "processNumber",
    "paymentMethod",
    "tenantId",
    "createdById",
    "canceledById",
    "clientId",
    "processId",
    "partnerLawyerId",
    "recurrenceId",
    "canceledPaidAmount",
  ];

  it("tira observações, motivo, processo e ids internos; mantém valores e datas como dia", async () => {
    db.rows = [
      entry(10, "2026-10-10", {
        notes: "Cliente pediu sigilo — CPF 123.456.789-00",
        cancelReason: "motivo interno",
        paymentMethod: "pix",
        processId: 99,
        process: { processNumber: "0000001-00.2026.8.26.0100" },
        paidAt: new Date("2026-10-08T15:00:00.000Z"),
        paidAmount: new Prisma.Decimal("400.25"),
      }),
    ];
    const [lean] = (await listEntryPage(query({}), TENANT)).entries.map(
      toLeanEntry,
    );

    for (const field of SENSITIVE) expect(lean).not.toHaveProperty(field);
    expect(JSON.stringify(lean)).not.toContain("123.456.789-00");
    expect(lean).toEqual({
      id: 10,
      type: "receita",
      description: "Honorários 10",
      category: "honorarios_contratuais",
      categoryLabel: expect.any(String),
      amount: 1000.5,
      paidAmount: 400.25,
      remainingAmount: 600.25,
      dueDate: "2026-10-10",
      paidAt: "2026-10-08",
      competenceMonth: null,
      status: "parcial",
      canceled: false,
      clientName: "Maria Exemplo",
      installmentNumber: 1,
      installmentTotal: 1,
      agreementId: null,
      agreementInstallmentId: null,
      feeAmount: null,
      succumbencyFeeAmount: null,
      clientAmount: null,
    });
  });

  it("parcela de acordo: acordo, honorário e valor do cliente", async () => {
    db.rows = [
      entry(12, "2026-10-10", {
        amount: new Prisma.Decimal("1000"),
        agreementInstallment: {
          id: 44,
          agreementId: 8,
          installmentNumber: 2,
          feeAmount: new Prisma.Decimal("400"),
          succumbencyFeeAmount: new Prisma.Decimal("50"),
        },
      }),
    ];
    const [lean] = (await listEntryPage(query({}), TENANT)).entries.map(
      toLeanEntry,
    );
    expect(lean).toMatchObject({
      agreementId: 8,
      agreementInstallmentId: 44,
      feeAmount: 400,
      succumbencyFeeAmount: 50,
      clientAmount: 600,
    });
  });

  it("cancelado: canceled true e status cancelado", async () => {
    db.rows = [
      entry(11, "2026-10-10", {
        canceledAt: new Date("2026-10-09T15:00:00.000Z"),
      }),
    ];
    const [lean] = (await listEntryPage(query({}), TENANT)).entries.map(
      toLeanEntry,
    );
    expect(lean).toMatchObject({ canceled: true, status: "cancelado" });
  });
});

describe("listEntries (GET /financeiro) — contrato preservado", () => {
  it("mesmas linhas e paginação de listEntryPage, mais summary e groupSummaries", async () => {
    const filters = query({ pageSize: "3" });
    const full = await listEntries(filters, TENANT);
    const page = await listEntryPage(filters, TENANT);

    expect(Object.keys(full).sort()).toEqual(
      [
        "entries",
        "groupSummaries",
        "nextCursor",
        "page",
        "pageSize",
        "summary",
        "total",
      ].sort(),
    );
    expect(full.entries.map((e) => e.id)).toEqual(
      page.entries.map((e) => e.id),
    );
    expect(full.nextCursor).toBe(page.nextCursor);
    expect(full.entries[0]).toHaveProperty("notes");
    expect(full.summary).toHaveProperty("periodo");
  });
});
