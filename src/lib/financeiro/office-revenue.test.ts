/**
 * office-revenue — helpers adicionados na F4A (repartição por advogado e
 * valor pago de despesa) contra as funções autoritativas que já existiam.
 */
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  expensePaidAmount,
  officeNetRevenuePaidAmount,
  officeRevenuePaidAmount,
  partnerShareAmount,
  partnerSharesByLawyer,
  type RevenueEntryLike,
} from "./office-revenue";

const d = (value: string | number) => new Prisma.Decimal(value);

const installment = (
  partners: {
    lawyerId?: number;
    participationType: string;
    percentage: number | null;
    includeSuccumbency?: boolean;
  }[],
): RevenueEntryLike & { paidAmount: Prisma.Decimal | null } => ({
  amount: d(5000),
  paidAmount: d(5000),
  agreementInstallment: {
    feeAmount: d(1500),
    succumbencyFeeAmount: d(500),
    agreement: {
      process: {
        partnerLawyers: partners.map((p) => ({
          ...p,
          percentage: p.percentage === null ? null : d(p.percentage),
          includeSuccumbency: p.includeSuccumbency ?? false,
        })),
      },
    },
  },
});

describe("partnerSharesByLawyer", () => {
  it("reparte exatamente a participação deduzida da receita (uma vez só)", () => {
    const entry = installment([
      { lawyerId: 1, participationType: "percentual_ambos", percentage: 20 },
      { lawyerId: 2, participationType: "fixo", percentage: null },
    ]);
    const shares = partnerSharesByLawyer(entry);
    expect(shares).toEqual([{ lawyerId: 1, amount: 400 }]);
    expect(shares.reduce((s, x) => s + x.amount, 0)).toBe(
      partnerShareAmount(entry),
    );
    // parte do cliente (3.500) nunca entra; escritório fica com 2.000 - 400
    expect(officeRevenuePaidAmount(entry)).toBe(2000);
    expect(officeNetRevenuePaidAmount(entry)).toBe(1600);
  });

  it("receita manual (sem parcela de acordo): sem participação apurada", () => {
    const manual = {
      amount: d(1000),
      paidAmount: null,
      agreementInstallment: null,
    };
    expect(partnerSharesByLawyer(manual)).toEqual([]);
    expect(officeNetRevenuePaidAmount(manual)).toBe(1000);
  });
});

describe("expensePaidAmount", () => {
  it("valor pago informado na baixa; sem ele, o valor do lançamento", () => {
    expect(expensePaidAmount({ amount: d(300), paidAmount: d(280) })).toBe(280);
    expect(expensePaidAmount({ amount: d(300), paidAmount: null })).toBe(300);
  });
});
