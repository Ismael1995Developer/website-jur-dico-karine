import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry: { fields: { amount: "FinancialEntry.amount" } } },
}));

const {
  futureRecurrenceWhere,
  fullyPaidWhere,
  openBalanceWhere,
  partiallyPaidWhere,
  payablePortfolioWhere,
  recurrenceHorizonLimit,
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

describe("carteira 'a pagar' com o horizonte único (itens 8 e 16)", () => {
  const now = new Date("2026-10-08T15:00:00.000Z");

  it("a pagar = saldo em aberto, menos a recorrência sem baixa além de M+2", () => {
    const where = payablePortfolioWhere(now);
    const [open, window] = (where.AND as object[]) ?? [];
    expect(open).toEqual(openBalanceWhere());
    expect(window).toEqual({ NOT: futureRecurrenceWhere(now) });
  });

  it("futuro = recorrência sem baixa com vencimento depois do fim de M+2", () => {
    const future = futureRecurrenceWhere(now);
    expect(future).toMatchObject({ recurrenceId: { not: null }, paidAt: null });
    const limit = (future.dueDate as { gte: Date }).gte;
    // Primeiro dia depois do fim de dezembro/2026 (M+2 a partir de outubro).
    expect(limit.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(recurrenceHorizonLimit(now, 3).toISOString().slice(0, 10)).toBe(
      "2027-02-01",
    );
  });
});
