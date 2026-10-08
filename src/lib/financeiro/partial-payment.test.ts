import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import {
  computeEntryStatus,
  isPartialPayment,
  remainingAmount,
} from "./entry-status";
import {
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenuePaidAmount,
  openFraction,
  paidFraction,
  partnerSharePaidAmount,
  type RevenueEntryLike,
} from "./office-revenue";

/** Item 4 — status "parcial" com saldo restante; item 12 — parte do
 * parceiro proporcional ao que foi efetivamente recebido. */

const NOW = new Date("2026-10-08T15:00:00.000Z");
const PAID_AT = new Date("2026-10-01T15:00:00.000Z");
const d = (value: number) => new Prisma.Decimal(value);

describe("status parcial (item 4)", () => {
  it("baixa com valor menor que o lançamento é parcial", () => {
    expect(isPartialPayment(1000, PAID_AT, 400)).toBe(true);
    expect(
      computeEntryStatus("2026-09-30", PAID_AT, NOW, null, {
        amount: 1000,
        paidAmount: 400,
      }),
    ).toBe("parcial");
  });

  it("valor pago igual (ou meio centavo abaixo) é pago", () => {
    expect(isPartialPayment(1000, PAID_AT, 1000)).toBe(false);
    expect(isPartialPayment(1000, PAID_AT, 999.996)).toBe(false);
  });

  it("baixa antiga sem valor informado conta como paga integral", () => {
    expect(isPartialPayment(1000, PAID_AT, null)).toBe(false);
    expect(
      remainingAmount({ amount: 1000, paidAt: PAID_AT, paidAmount: null }),
    ).toBe(0);
  });

  it("saldo restante: inteiro em aberto, diferença no parcial, zero se cancelado", () => {
    expect(remainingAmount({ amount: 1000, paidAt: null })).toBe(1000);
    expect(
      remainingAmount({ amount: 1000, paidAt: PAID_AT, paidAmount: 400 }),
    ).toBe(600);
    expect(
      remainingAmount({
        amount: 1000,
        paidAt: PAID_AT,
        paidAmount: 400,
        canceledAt: NOW,
      }),
    ).toBe(0);
  });

  it("cancelado prevalece sobre parcial", () => {
    expect(
      computeEntryStatus("2026-09-30", PAID_AT, NOW, NOW, {
        amount: 1000,
        paidAmount: 400,
      }),
    ).toBe("cancelado");
  });

  it("caso real (lançamento 278): R$ 1.500 com R$ 500 pagos fica parcial com R$ 1.000 em aberto", () => {
    const entry = { amount: 1500, paidAt: PAID_AT, paidAmount: 500 };
    expect(
      computeEntryStatus("2026-09-10", entry.paidAt, NOW, null, entry),
    ).toBe("parcial");
    expect(remainingAmount(entry)).toBe(1000);
  });
});

describe("parte do parceiro proporcional ao recebido (item 12)", () => {
  // Parcela de R$ 2.000 (honorários R$ 2.000), parceiro 50% sem sucumbência.
  const installmentEntry = (
    paidAmount: number | null,
    paidAt: Date | null,
  ): RevenueEntryLike & {
    paidAt: Date | null;
    paidAmount: Prisma.Decimal | null;
  } => ({
    amount: d(2000),
    paidAt,
    paidAmount: paidAmount == null ? null : d(paidAmount),
    agreementInstallment: {
      feeAmount: d(2000),
      succumbencyFeeAmount: d(0),
      agreement: {
        process: {
          partnerLawyers: [
            {
              participationType: "percentual_contratual",
              percentage: d(50),
              includeSuccumbency: true,
            },
          ],
        },
      },
    },
  });

  it("fração paga e em aberto", () => {
    expect(paidFraction({ amount: 2000, paidAmount: 500 })).toBe(0.25);
    expect(paidFraction({ amount: 2000, paidAmount: null })).toBe(1);
    expect(paidFraction({ amount: 2000, paidAmount: 3000 })).toBe(1);
    expect(
      openFraction({ amount: 2000, paidAt: PAID_AT, paidAmount: 500 }),
    ).toBe(0.75);
    expect(openFraction({ amount: 2000, paidAt: null })).toBe(1);
  });

  it("parcial de 25%: bruto, parceiro e líquido contam 25%", () => {
    const entry = installmentEntry(500, PAID_AT);
    expect(officeRevenuePaidAmount(entry)).toBe(500);
    expect(partnerSharePaidAmount(entry)).toBe(250);
    expect(officeNetRevenuePaidAmount(entry)).toBe(250);
    // O que falta receber leva o restante do líquido (75% de R$ 1.000).
    expect(officeNetRevenueOpenAmount(entry)).toBe(750);
  });

  it("quitada: bruto 2.000, parceiro 1.000, líquido 1.000", () => {
    const entry = installmentEntry(2000, PAID_AT);
    expect(officeRevenuePaidAmount(entry)).toBe(2000);
    expect(partnerSharePaidAmount(entry)).toBe(1000);
    expect(officeNetRevenuePaidAmount(entry)).toBe(1000);
    expect(officeNetRevenueOpenAmount(entry)).toBe(0);
  });
});
