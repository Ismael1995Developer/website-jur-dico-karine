import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  financialEntry: { findMany: vi.fn() },
  contract: { count: vi.fn() },
  client: { count: vi.fn() },
  agreementInstallment: { findMany: vi.fn() },
  marketingInvestment: { aggregate: vi.fn() },
  marketingCampaignInsight: { aggregate: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { getProfitabilitySummary } from "./repository";
import { resolveRentabilidadePeriod } from "./period";

const range = resolveRentabilidadePeriod({ kind: "year", year: 2026 });
const TENANT = "karine";
const PAID_AT = new Date("2026-05-10T15:00:00.000Z");

// Parcela de R$2.000 (honorário R$600 + sucumbência R$200) com R$500
// recebidos: 25% pago, 75% ainda a receber.
const partialInstallment = {
  feeAmount: 600,
  succumbencyFeeAmount: 200,
  agreement: { process: null },
  financialEntry: { paidAt: PAID_AT, amount: 2_000, paidAmount: 500 },
};

describe("getProfitabilitySummary — parcela de acordo paga em parte", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.contract.count.mockResolvedValue(0);
    prismaMock.client.count.mockResolvedValue(0);
    prismaMock.marketingInvestment.aggregate.mockResolvedValue({
      _sum: { amount: 0 },
    });
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 0 },
    });
    prismaMock.agreementInstallment.findMany.mockResolvedValue([
      partialInstallment,
    ]);
    prismaMock.financialEntry.findMany.mockImplementation(
      async ({ where }: { where: { type: string } }) =>
        where.type === "receita"
          ? [
              {
                amount: 2_000,
                paidAmount: 500,
                paidAt: PAID_AT,
                category: null,
                clientId: 1,
                processId: null,
                agreementInstallment: {
                  feeAmount: 600,
                  succumbencyFeeAmount: 200,
                },
              },
            ]
          : [],
    );
  });

  it("receita de caixa conta só a proporção recebida dos honorários", async () => {
    const summary = await getProfitabilitySummary(range, {}, TENANT);

    expect(summary.honorariosRecebidos).toBeCloseTo(150);
    expect(summary.sucumbenciaRecebida).toBeCloseTo(50);
    expect(summary.receita).toBeCloseTo(200);
  });

  it("previsto x recebido: o saldo da parcela continua a receber", async () => {
    const summary = await getProfitabilitySummary(range, {}, TENANT);

    expect(summary.honorarios.previsto).toBe(600);
    expect(summary.honorarios.recebido).toBeCloseTo(150);
    expect(summary.sucumbencia.previsto).toBe(200);
    expect(summary.sucumbencia.recebido).toBeCloseTo(50);
  });
});
