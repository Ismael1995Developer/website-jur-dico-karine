import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  marketingInvestment: { groupBy: vi.fn() },
  lead: { groupBy: vi.fn(), findMany: vi.fn() },
  client: { findMany: vi.fn() },
  financialEntry: { findMany: vi.fn() },
  marketingCampaignInsight: { aggregate: vi.fn() },
  contract: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { getChannelPerformance } from "./repository";
import { resolveRentabilidadePeriod } from "./period";

const range = resolveRentabilidadePeriod({ kind: "year", year: 2026 });
const TENANT = "karine";

function metaRevenueRow(clientId: number) {
  // Épico 53: acordo bruto R$20.000, mas a receita do escritório (o que a
  // query realmente soma) é honorários+sucumbência = R$3.000+R$2.000=R$5.000.
  return {
    amount: 20_000,
    paidAmount: null,
    paidAt: new Date("2026-05-10"),
    category: null,
    clientId,
    processId: 1,
    agreementInstallment: { feeAmount: 3_000, succumbencyFeeAmount: 2_000 },
  };
}

describe("getChannelPerformance — Meta spend blending (Épico 21/52/53)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.lead.groupBy.mockResolvedValue([]);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.contract.findMany.mockResolvedValue([]);
  });

  it("ROAS usa a receita REAL do escritório, nunca o valor bruto do acordo (Épico 53)", async () => {
    prismaMock.marketingInvestment.groupBy.mockResolvedValue([]); // nenhum lançamento manual
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 1_000 },
    });
    prismaMock.client.findMany.mockResolvedValue([
      { id: 1, acquisitionChannel: "META_ADS", convertedFromLeadId: null },
    ]);
    prismaMock.financialEntry.findMany.mockResolvedValue([metaRevenueRow(1)]);

    const rows = await getChannelPerformance(range, TENANT);
    const meta = rows.find((r) => r.channel === "META_ADS");

    expect(meta?.investimento).toBe(1_000);
    expect(meta?.receita).toBe(5_000); // NUNCA 20_000
    expect(meta?.roas).toBe(5); // 5000/1000, NUNCA 20000/1000=20
  });

  it("gasto sincronizado da Meta nunca soma duas vezes com investimento manual de outro canal (Épico 21/52)", async () => {
    // Cenário do prompt: dois dias de insight (01/08 R$100, 02/08 R$200) já
    // vêm PRÉ-SOMADOS pelo aggregate do Postgres — a aplicação só precisa
    // não somar de novo em outro lugar.
    prismaMock.marketingInvestment.groupBy.mockResolvedValue([
      { channel: "GOOGLE_ADS", _sum: { amount: 500 } },
    ]);
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 300 },
    });
    prismaMock.client.findMany.mockResolvedValue([]);
    prismaMock.financialEntry.findMany.mockResolvedValue([]);

    const rows = await getChannelPerformance(range, TENANT);
    const meta = rows.find((r) => r.channel === "META_ADS");
    const google = rows.find((r) => r.channel === "GOOGLE_ADS");

    expect(meta?.investimento).toBe(300); // não 600
    expect(google?.investimento).toBe(500); // manual, não tocado pela Meta
  });

  it("PAID_CHANNELS: canal pago com investimento calcula CPL/CAC/ROAS (Épico 22)", async () => {
    prismaMock.marketingInvestment.groupBy.mockResolvedValue([]);
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: 200 },
    });
    prismaMock.lead.groupBy.mockResolvedValue([
      { source: "META_ADS", _count: { _all: 10 } },
    ]);
    prismaMock.client.findMany.mockResolvedValue([
      { id: 1, acquisitionChannel: "META_ADS", convertedFromLeadId: null },
    ]);
    prismaMock.financialEntry.findMany.mockResolvedValue([metaRevenueRow(1)]);

    const rows = await getChannelPerformance(range, TENANT);
    const meta = rows.find((r) => r.channel === "META_ADS");

    expect(meta?.cpl).toBe(20); // 200/10
    expect(meta?.cac).toBe(200); // 200/1 cliente
    expect(meta?.roas).not.toBeNull();
  });

  it("MANUAL_ONLY_CHANNELS: investimento lançado por engano em canal não pago não gera CPL/CAC/ROAS (Épico 22/57)", async () => {
    // INDICACAO é MANUAL_ONLY — mesmo com investimento (erro de lançamento)
    // e clientes atribuídos, essas métricas continuam null, não inventadas.
    prismaMock.marketingInvestment.groupBy.mockResolvedValue([
      { channel: "INDICACAO", _sum: { amount: 500 } },
    ]);
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: null },
    });
    prismaMock.lead.groupBy.mockResolvedValue([
      { source: "INDICACAO", _count: { _all: 4 } },
    ]);
    prismaMock.client.findMany.mockResolvedValue([
      { id: 2, acquisitionChannel: "INDICACAO", convertedFromLeadId: null },
    ]);
    prismaMock.financialEntry.findMany.mockResolvedValue([metaRevenueRow(2)]);

    const rows = await getChannelPerformance(range, TENANT);
    const indicacao = rows.find((r) => r.channel === "INDICACAO");

    expect(indicacao?.investimento).toBe(500); // o valor aparece...
    expect(indicacao?.cpl).toBeNull(); // ...mas nenhuma métrica de canal pago é inventada
    expect(indicacao?.cac).toBeNull();
    expect(indicacao?.roas).toBeNull();
  });

  it("Fase 1.2C: toda query é filtrada por tenantId", async () => {
    prismaMock.marketingInvestment.groupBy.mockResolvedValue([]);
    prismaMock.marketingCampaignInsight.aggregate.mockResolvedValue({
      _sum: { spend: null },
    });
    prismaMock.client.findMany.mockResolvedValue([
      { id: 1, acquisitionChannel: "META_ADS", convertedFromLeadId: null },
    ]);
    prismaMock.financialEntry.findMany.mockResolvedValue([metaRevenueRow(1)]);

    await getChannelPerformance(range, TENANT);

    for (const mockFn of [
      prismaMock.marketingInvestment.groupBy,
      prismaMock.lead.groupBy,
      prismaMock.client.findMany,
      prismaMock.financialEntry.findMany,
      prismaMock.contract.findMany,
    ]) {
      for (const call of mockFn.mock.calls) {
        expect(call[0].where).toMatchObject({ tenantId: TENANT });
      }
    }
  });
});
