import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry: { fields: { amount: "FinancialEntry.amount" } } },
}));

const {
  fullyPaidWhere,
  openBalanceWhere,
  partiallyPaidWhere,
  payablePortfolioWhere,
} = await import("./payment-where");

/** Itens 4 e 8 — condições de consulta do parcial e da carteira "a pagar". */

describe("condições de pagamento (item 4)", () => {
  it("quitado: baixa legada sem valor OU valor pago >= valor", () => {
    expect(fullyPaidWhere()).toEqual({
      paidAt: { not: null },
      OR: [
        { paidAmount: null },
        { paidAmount: { gte: "FinancialEntry.amount" } },
      ],
    });
  });

  it("parcial: baixa com valor pago < valor", () => {
    expect(partiallyPaidWhere()).toEqual({
      paidAt: { not: null },
      paidAmount: { lt: "FinancialEntry.amount" },
    });
  });

  it("em aberto inclui o saldo do parcial", () => {
    expect(openBalanceWhere()).toEqual({
      OR: [{ paidAt: null }, partiallyPaidWhere()],
    });
  });
});

describe("carteira 'a pagar' com horizonte de 12 meses (item 8)", () => {
  it("ocorrência de recorrência só conta até o fim de M+2; avulsa sempre conta", () => {
    const where = payablePortfolioWhere(new Date("2026-10-08T15:00:00.000Z"));
    const [open, window] = (where.AND as object[]) ?? [];
    expect(open).toEqual(openBalanceWhere());
    const or = (window as { OR: Record<string, unknown>[] }).OR;
    expect(or[0]).toEqual({ recurrenceId: null });
    const limit = (or[1].dueDate as { lt: Date }).lt;
    // Primeiro dia depois do fim de dezembro/2026 (M+2 a partir de outubro).
    expect(limit.toISOString().slice(0, 10)).toBe("2027-01-01");
  });
});
