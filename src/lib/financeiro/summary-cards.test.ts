import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

/**
 * Cards do Financeiro (itens 15, 16 e 20) sobre um banco em memória que
 * avalia o `where` que `computeSummary` gera de verdade — horizonte único das
 * recorrências, parcial, competência e repasse a parceiro.
 *
 * "Hoje" = 08/10/2026; horizonte padrão M+2 → recorrência até 31/12/2026.
 */

const AMOUNT_REF = "FinancialEntry.amount";
type Row = Record<string, unknown> & { id: number };
const db = vi.hoisted(() => ({ rows: [] as Row[] }));

function plain(value: unknown): unknown {
  if (value instanceof Date) return value.getTime();
  if (value instanceof Prisma.Decimal) return value.toNumber();
  return value;
}

function compare(row: Row, actual: unknown, op: string, raw: unknown): boolean {
  if (op === "not")
    return raw === null ? actual != null : plain(actual) !== plain(raw);
  if (op === "in") return (raw as unknown[]).includes(actual);
  if (actual == null) return false;
  const value = plain(actual) as number;
  const expected = (
    raw === AMOUNT_REF ? plain(row.amount) : plain(raw)
  ) as number;
  if (op === "gte") return value >= expected;
  if (op === "gt") return value > expected;
  if (op === "lt") return value < expected;
  if (op === "lte") return value <= expected;
  throw new Error(`operador não simulado: ${op}`);
}

function matches(row: Row, where: unknown): boolean {
  if (!where) return true;
  return Object.entries(where as Record<string, unknown>).every(
    ([field, cond]): boolean => {
      if (field === "AND")
        return (Array.isArray(cond) ? cond : [cond]).every((w) =>
          matches(row, w),
        );
      if (field === "OR")
        return (cond as unknown[]).some((w) => matches(row, w));
      if (field === "NOT")
        return (Array.isArray(cond) ? cond : [cond]).every(
          (w) => !matches(row, w),
        );
      if (field === "partnerLawyer") {
        const relation = row.partnerLawyer as Row | null;
        const is = (cond as { is: unknown }).is;
        return is === null
          ? relation == null
          : relation != null && matches(relation, is);
      }
      const actual = row[field];
      if (cond === null) return actual == null;
      if (typeof cond !== "object" || cond instanceof Date)
        return plain(actual) === plain(cond);
      return Object.entries(cond as Record<string, unknown>).every(
        ([op, raw]) => compare(row, actual, op, raw),
      );
    },
  );
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    financialEntry: {
      findMany: vi.fn(async ({ where }: { where: unknown }) =>
        db.rows.filter((row) => matches(row, where)),
      ),
      fields: { amount: AMOUNT_REF },
    },
  },
}));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

const { computeSummary } = await import("./finance-repository");

const TENANT = "karine";
const NOW = new Date("2026-10-08T15:00:00.000Z");
const day = (key: string) => new Date(`${key}T15:00:00.000Z`);
const month = (key: string) => new Date(`${key}-01T00:00:00.000Z`);
const JULIANO = { participationType: "percentual_contratual" };

function despesa(
  id: number,
  amount: number,
  due: string,
  extra: Partial<Row> = {},
): Row {
  return {
    id,
    tenantId: TENANT,
    type: "despesa",
    amount: new Prisma.Decimal(amount),
    paidAmount: null,
    paidAt: null,
    dueDate: day(due),
    canceledAt: null,
    clientId: null,
    recurrenceId: null,
    competenceMonth: null,
    partnerLawyer: null,
    agreementInstallment: null,
    // Coluna com default false: lançamento antigo continua no caixa.
    paidOutside: false,
    ...extra,
  };
}

const paid = (amount: number, on: string) => ({
  paidAt: day(on),
  paidAmount: new Prisma.Decimal(amount),
});

/** Carteira de exemplo (valores redondos, nomes dos casos reais). */
function seed(): Row[] {
  return [
    despesa(1, 100, "2026-10-05", paid(100, "2026-10-05")),
    // Parcial (caso do id 278): 1.000, pagos 600, faltam 400.
    despesa(278, 1000, "2026-10-10", paid(600, "2026-10-09")),
    // Recorrências: nov/26 dentro do horizonte; jan/27 além; fev/27 paga antes.
    despesa(300, 60, "2026-11-10", { recurrenceId: 9 }),
    despesa(301, 60, "2027-01-10", { recurrenceId: 9 }),
    despesa(302, 60, "2027-02-10", {
      recurrenceId: 9,
      ...paid(60, "2026-10-08"),
    }),
    // Repasse ao Juliano já vinculado à parcela (não é despesa do escritório).
    despesa(400, 1560, "2026-10-06", {
      partnerLawyer: JULIANO,
      ...paid(1560, "2026-10-06"),
    }),
    // Repasse em aberto: entra no "a pagar", separado em aPagarRepasses.
    despesa(401, 500, "2026-10-20", { partnerLawyer: JULIANO }),
    // Pró-labore de setembro pago em 05/10 (caso do id 228).
    despesa(228, 6000, "2026-10-05", {
      competenceMonth: month("2026-09"),
      ...paid(6000, "2026-10-05"),
    }),
    // Repasse lançado como despesa avulsa (ainda não vinculado).
    despesa(500, 2000, "2026-10-07", paid(2000, "2026-10-07")),
    // Cancelada: fora de tudo.
    despesa(600, 999, "2026-10-01", { canceledAt: day("2026-10-02") }),
  ];
}

describe("cards do Financeiro — horizonte único e parcial (item 16)", () => {
  beforeEach(() => {
    db.rows = seed();
  });

  it("sem período: 'a pagar' e o resumo usam o mesmo horizonte; futuro separado", async () => {
    const summary = await computeSummary(
      TENANT,
      undefined,
      undefined,
      undefined,
      NOW,
    );

    // Pago: 100 + 600 (parcial) + 60 (fev/27 pago antes) + 6.000 + 2.000.
    expect(summary.pago).toBe(8760);
    // A pagar: 400 (saldo do parcial) + 60 (nov/26) + 500 (repasse).
    expect(summary.aPagar).toBe(960);
    expect(summary.aPagarRepasses).toBe(500);

    const { periodo } = summary;
    expect(periodo.despesasPagas).toBe(summary.pago);
    expect(periodo.despesasAPagar).toBe(
      summary.aPagar - summary.aPagarRepasses,
    );
    expect(periodo.despesas).toBe(
      periodo.despesasPagas + periodo.despesasAPagar,
    );
    expect(periodo.despesas).toBe(9220);
    // jan/27 (sem baixa) fica fora das despesas e aparece como futuro.
    expect(periodo.despesasFuturas).toBe(60);
  });

  it("parcial conta o valor cheio nas despesas: pago em 'pagas', saldo em 'a pagar'", async () => {
    db.rows = [despesa(278, 1000, "2026-10-10", paid(600, "2026-10-09"))];
    const { periodo, aPagar, pago } = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );
    expect(periodo).toMatchObject({
      despesas: 1000,
      despesasPagas: 600,
      despesasAPagar: 400,
    });
    expect(aPagar).toBe(400);
    expect(pago).toBe(600);
  });

  it("reduzir o horizonte não some com nada: o que sai do 'a pagar' vira 'futuro'", async () => {
    db.rows = [
      despesa(300, 60, "2026-11-10", { recurrenceId: 9 }),
      despesa(301, 60, "2026-12-10", { recurrenceId: 9 }),
      despesa(302, 60, "2027-01-10", { recurrenceId: 9 }),
    ];
    const { aPagar, periodo } = await computeSummary(
      TENANT,
      undefined,
      undefined,
      undefined,
      NOW,
    );
    expect(aPagar + periodo.despesasFuturas).toBe(180);
    expect(aPagar).toBe(120);
  });
});

describe("mês de competência (item 20)", () => {
  beforeEach(() => {
    db.rows = seed();
  });

  it("pró-labore de setembro pago em 05/10 conta em setembro, não em outubro", async () => {
    const setembro = await computeSummary(
      TENANT,
      undefined,
      "2026-09-01",
      "2026-09-30",
      NOW,
    );
    expect(setembro.periodo.despesas).toBe(6000);
    expect(setembro.periodo.despesasPagas).toBe(6000);

    const outubro = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );
    // 100 + 1.000 (parcial cheio) + 2.000 (avulsa); sem o pró-labore nem repasses.
    expect(outubro.periodo.despesas).toBe(3100);
    expect(outubro.periodo.despesasPagas).toBe(2700);
    expect(outubro.periodo.despesasAPagar).toBe(400);
  });

  it("sem competência, vale o mês do vencimento (nada muda para lançamento antigo)", async () => {
    db.rows = [despesa(1, 100, "2026-10-05", paid(100, "2026-10-05"))];
    const outubro = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );
    expect(outubro.periodo.despesas).toBe(100);
    const setembro = await computeSummary(
      TENANT,
      undefined,
      "2026-09-01",
      "2026-09-30",
      NOW,
    );
    expect(setembro.periodo.despesas).toBe(0);
  });

  it("competência entra pelo MÊS: período de 15/09 a 14/10 inclui setembro e outubro", async () => {
    db.rows = [
      despesa(228, 6000, "2026-10-05", {
        competenceMonth: month("2026-09"),
        ...paid(6000, "2026-10-05"),
      }),
      despesa(229, 6000, "2026-11-05", { competenceMonth: month("2026-10") }),
    ];
    const { periodo } = await computeSummary(
      TENANT,
      undefined,
      "2026-09-15",
      "2026-10-14",
      NOW,
    );
    expect(periodo.despesas).toBe(12000);
  });
});

describe("repasse ao parceiro (item 15)", () => {
  beforeEach(() => {
    db.rows = seed();
  });

  it("repasse vinculado não é despesa do escritório; vincular a avulsa tira o desconto duplo", async () => {
    const antes = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );

    // Mesmo efeito do script repasses-duplicados.ts --apply: a despesa avulsa
    // passa a ser a baixa do repasse (partnerLawyer percentual), sem mudar
    // valor nem data.
    db.rows = db.rows.map((row) =>
      row.id === 500 ? { ...row, partnerLawyer: JULIANO } : row,
    );
    const depois = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );

    expect(antes.periodo.despesas - depois.periodo.despesas).toBe(2000);
    expect(antes.pago - depois.pago).toBe(2000);
    expect(depois.periodo.despesas).toBe(1100);
    // O repasse de 1.560 já vinculado nunca entrou em nenhum dos dois.
    expect(antes.periodo.despesasPagas).toBe(2700);
  });

  it("repasse pago por fora quita o parceiro e não entra no caixa", async () => {
    db.rows = [
      despesa(1, 100, "2026-10-05", paid(100, "2026-10-05")),
      despesa(2, 400, "2026-10-06", {
        paidOutside: true,
        partnerLawyer: JULIANO,
        ...paid(400, "2026-10-06"),
      }),
    ];
    const summary = await computeSummary(
      TENANT,
      undefined,
      "2026-10-01",
      "2026-10-31",
      NOW,
    );
    expect(summary.periodo.despesas).toBe(100);
    expect(summary.pago).toBe(100);
  });

  it("repasse em aberto fica no 'a pagar' (é obrigação), mas separado", async () => {
    const summary = await computeSummary(
      TENANT,
      undefined,
      undefined,
      undefined,
      NOW,
    );
    expect(summary.aPagarRepasses).toBe(500);
    expect(summary.aPagar - summary.aPagarRepasses).toBe(
      summary.periodo.despesasAPagar,
    );
  });
});
