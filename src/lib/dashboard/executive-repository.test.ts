import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveDashboardPeriod } from "./period";

const financialEntry = vi.hoisted(() => ({
  findMany: vi.fn(),
  aggregate: vi.fn(),
  fields: { amount: "FinancialEntry.amount" },
}));
const client = vi.hoisted(() => ({ count: vi.fn(), findMany: vi.fn() }));
const lead = vi.hoisted(() => ({ count: vi.fn() }));
const process = vi.hoisted(() => ({ count: vi.fn() }));
const agreement = vi.hoisted(() => ({ count: vi.fn() }));
const attendance = vi.hoisted(() => ({ count: vi.fn() }));
const legalAction = vi.hoisted(() => ({ count: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    financialEntry,
    client,
    lead,
    process,
    agreement,
    attendance,
    legalAction,
  },
}));

import {
  computeExecutiveCommercial,
  computeExecutiveFinance,
  computeQuarterlyEstimate,
  getCommercialSeries,
  getRevenueSeries,
} from "./executive-repository";

const NOW = new Date("2026-08-10T15:00:00-03:00");
const TENANT = "karine";

describe("computeExecutiveFinance", () => {
  beforeEach(() => vi.clearAllMocks());

  it("receita usa officeNetRevenueAmount — repasse ao cliente nunca conta", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    financialEntry.findMany
      .mockResolvedValueOnce([
        // receita paga no mês: R$30k bruto, só R$9k é honorário.
        {
          amount: 30_000,
          paidAmount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ]) // sumPaidReceita (mês atual)
      .mockResolvedValueOnce([]) // sumPaidDespesa (mês atual)
      .mockResolvedValueOnce([]) // sumPaidReceita (mês anterior)
      .mockResolvedValueOnce([]) // receitasAbertas
      .mockResolvedValueOnce([]) // vencidas
      .mockResolvedValueOnce([
        // previsto do período (competência): uma parcela de R$5k ainda não
        // paga vencendo dentro do range — é o indicador que enxerga acordo
        // futuro antes do recebimento.
        {
          amount: 5_000,
          paidAt: null,
          dueDate: range.start,
          agreementInstallment: { feeAmount: 5_000, succumbencyFeeAmount: 0 },
        },
      ]); // previstasNoPeriodo
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const result = await computeExecutiveFinance(range, TENANT);
    expect(result.receita).toBe(9_000);
    expect(result.despesas).toBe(0);
    expect(result.lucro).toBe(9_000);
    expect(result.saldo).toBe(9_000);
    expect(result.fluxoCaixa).toEqual({ entradas: 9_000, saidas: 0 });
    expect(result.previsto).toBe(5_000);
    expect(result.previstoAReceber).toBe(5_000);
    expect(result.brutoPrevisto).toBe(5_000);
    expect(result.participacaoParceiros).toBe(0);
  });

  it("a receber / vencido / previsto a receber somam só o saldo da baixa parcial", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    // Parcela de R$1.000 (honorário R$400) com R$250 recebidos: saldo = 75%.
    const partial = {
      amount: 1_000,
      paidAt: new Date("2026-08-01T15:00:00.000Z"),
      paidAmount: 250,
      dueDate: range.start,
      agreementInstallment: { feeAmount: 400, succumbencyFeeAmount: 0 },
    };
    financialEntry.findMany
      .mockResolvedValueOnce([]) // sumPaidReceita (mês atual)
      .mockResolvedValueOnce([]) // sumPaidDespesa (mês atual)
      .mockResolvedValueOnce([]) // sumPaidReceita (mês anterior)
      .mockResolvedValueOnce([
        partial,
        { amount: 500, paidAt: null, paidAmount: null },
      ]) // receitasAbertas
      .mockResolvedValueOnce([partial]) // vencidas
      .mockResolvedValueOnce([partial]); // previstasNoPeriodo
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const result = await computeExecutiveFinance(range, TENANT);
    expect(result.aReceber).toBe(800);
    expect(result.vencido).toBe(300);
    expect(result.previsto).toBe(400);
    expect(result.previstoAReceber).toBe(300);

    const [, , , abertas] = financialEntry.findMany.mock.calls.map(
      ([args]) => args,
    );
    expect(abertas.where).toMatchObject({
      tenantId: TENANT,
      canceledAt: null,
      OR: [
        { paidAt: null },
        {
          paidAt: { not: null },
          paidAmount: { lt: "FinancialEntry.amount" },
        },
      ],
    });
  });

  it("a pagar soma o saldo da despesa paga em parte", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 500 } }) // sem baixa
      .mockResolvedValueOnce({ _sum: { amount: 2_000, paidAmount: 1_500 } }); // parciais

    const result = await computeExecutiveFinance(range, TENANT);
    expect(result.aPagar).toBe(1_000);
    for (const [args] of financialEntry.aggregate.mock.calls)
      expect(args.where).toMatchObject({
        tenantId: TENANT,
        type: "despesa",
        canceledAt: null,
      });
    financialEntry.findMany.mockReset();
  });

  it("compara com o período anterior (receitaAnterior)", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    financialEntry.findMany
      .mockResolvedValueOnce([
        { amount: 1_000, paidAmount: 1_000, agreementInstallment: null },
      ]) // receita mês atual
      .mockResolvedValueOnce([]) // despesas mês atual
      .mockResolvedValueOnce([
        { amount: 800, paidAmount: 800, agreementInstallment: null },
      ]) // receita mês anterior
      .mockResolvedValueOnce([]) // receitasAbertas
      .mockResolvedValueOnce([]) // vencidas
      .mockResolvedValueOnce([]); // previstasNoPeriodo
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const result = await computeExecutiveFinance(range, TENANT);
    expect(result.receita).toBe(1_000);
    expect(result.receitaAnterior).toBe(800);
  });

  it("vencidos: limite é o dia civil de hoje em SP — vence hoje não conta nem às 21:30", async () => {
    // Antes: `dueDate < agora` — título que vence hoje (gravado ao meio-dia
    // de SP) já era "vencido" a partir das 12:00.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-08-11T00:30:00.000Z")); // 10/08 21:30 SP
      const range = resolveDashboardPeriod({ kind: "month" }, NOW);
      financialEntry.findMany.mockResolvedValue([]);
      financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

      await computeExecutiveFinance(range, TENANT);

      const vencidas = financialEntry.findMany.mock.calls
        .map(([args]) => args as { where: { dueDate?: { lt?: Date } } })
        .find((args) => args.where.dueDate?.lt !== undefined);
      expect(vencidas?.where.dueDate?.lt?.toISOString()).toBe(
        "2026-08-10T00:00:00.000Z",
      );
    } finally {
      vi.useRealTimers();
      financialEntry.findMany.mockReset();
      financialEntry.aggregate.mockReset();
    }
  });
});

describe("computeExecutiveCommercial", () => {
  beforeEach(() => vi.clearAllMocks());

  it("distingue novos clientes de contratos fechados (origem no CRM)", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    client.count
      .mockResolvedValueOnce(5) // novosClientes (todos criados no período)
      .mockResolvedValueOnce(3) // novosClientesAnterior
      .mockResolvedValueOnce(2) // contratosFechados (com convertedFromLeadId)
      .mockResolvedValueOnce(1) // contratosFechadosAnterior
      .mockResolvedValueOnce(40); // clientesAtivos
    lead.count.mockResolvedValueOnce(7); // clientesEmNegociacao
    process.count
      .mockResolvedValueOnce(12) // processosAtivos
      .mockResolvedValueOnce(6); // processosCriados (no período)
    agreement.count
      .mockResolvedValueOnce(4) // acordosFechados
      .mockResolvedValueOnce(9); // acordosAtivos
    attendance.count.mockResolvedValueOnce(8);
    legalAction.count.mockResolvedValueOnce(3);

    const result = await computeExecutiveCommercial(range, TENANT);
    expect(result.novosClientes).toBe(5);
    expect(result.contratosFechados).toBe(2);
    expect(result.clientesEmNegociacao).toBe(7);
    expect(result.atendimentos).toBe(8);
    expect(result.processosCriados).toBe(6);
    expect(result.acoesCriadas).toBe(3);

    // contratosFechados sempre filtra por convertedFromLeadId — a distinção
    // que evita duplicar/confundir com novosClientes.
    expect(client.count).toHaveBeenNthCalledWith(3, {
      where: expect.objectContaining({
        tenantId: TENANT,
        convertedFromLeadId: { not: null },
      }),
    });
    expect(lead.count).toHaveBeenCalledWith({
      where: {
        tenantId: TENANT,
        status: { in: ["EM_CONTATO", "QUALIFICADO"] },
        isBot: false,
      },
    });
  });

  it("Fase 1.2C: toda contagem é filtrada por tenantId", async () => {
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    client.count.mockResolvedValue(0);
    lead.count.mockResolvedValue(0);
    process.count.mockResolvedValue(0);
    agreement.count.mockResolvedValue(0);
    attendance.count.mockResolvedValue(0);
    legalAction.count.mockResolvedValue(0);

    await computeExecutiveCommercial(range, TENANT);

    for (const mockFn of [
      client.count,
      lead.count,
      agreement.count,
      attendance.count,
    ]) {
      for (const call of mockFn.mock.calls) {
        expect(call[0].where).toMatchObject({ tenantId: TENANT });
      }
    }
    // Processos e ações: escritório OU legado sem tenant (ver scope.ts).
    for (const mockFn of [process.count, legalAction.count]) {
      expect(mockFn).toHaveBeenCalled();
      for (const call of mockFn.mock.calls) {
        expect(call[0].where).toMatchObject({
          OR: [{ tenantId: TENANT }, { tenantId: null }],
        });
        expect(call[0].where).not.toHaveProperty("tenantId");
      }
    }
  });

  it("ações cadastradas contam as criadas sem tenant (92 no quadro × 0 no Dashboard)", async () => {
    // Antes: `legalAction.count({ where: { tenantId, createdAt } })` — as
    // ações da tela de Ações nasciam com tenantId nulo e nunca entravam.
    const range = resolveDashboardPeriod({ kind: "month" }, NOW);
    client.count.mockResolvedValue(0);
    lead.count.mockResolvedValue(0);
    process.count.mockResolvedValue(0);
    agreement.count.mockResolvedValue(0);
    attendance.count.mockResolvedValue(0);
    legalAction.count.mockResolvedValue(0);

    await computeExecutiveCommercial(range, TENANT);

    expect(legalAction.count).toHaveBeenCalledWith({
      where: {
        OR: [{ tenantId: TENANT }, { tenantId: null }],
        createdAt: { gte: range.start, lt: range.end },
      },
    });
  });
});

describe("computeQuarterlyEstimate", () => {
  beforeEach(() => vi.clearAllMocks());

  it("é sempre marcada explicitamente como estimativa e usa os 3 meses fechados anteriores", async () => {
    // NOW = agosto/2026 → os 3 meses fechados são maio, junho e julho.
    financialEntry.findMany
      .mockResolvedValueOnce([
        {
          amount: 3_000,
          paidAmount: 3_000,
          paidAt: new Date("2026-05-15T15:00:00.000Z"),
          agreementInstallment: null,
        },
        {
          amount: 3_000,
          paidAmount: 3_000,
          paidAt: new Date("2026-06-15T15:00:00.000Z"),
          agreementInstallment: null,
        },
        {
          amount: 3_000,
          paidAmount: 3_000,
          paidAt: new Date("2026-07-15T15:00:00.000Z"),
          agreementInstallment: null,
        },
      ]) // receita do trimestre inteiro em 1 consulta
      .mockResolvedValueOnce([]); // despesa
    client.findMany.mockResolvedValueOnce([
      {
        createdAt: new Date("2026-06-10T15:00:00.000Z"),
        convertedFromLeadId: null,
      },
    ]);

    const result = await computeQuarterlyEstimate(TENANT, NOW);
    expect(result.isEstimate).toBe(true);
    expect(result.basedOnMonths).toBe(3);
    expect(result.receitaMediaMensal).toBe(3_000);
    expect(result.projecaoProximoMes.receita).toBe(3_000);
    expect(result.novosClientesMediaMensal).toBeCloseTo(1 / 3);
  });
});

describe("performance — séries mensais não fazem 1 consulta por mês (Épico 09.1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("getRevenueSeries no ano inteiro (12 meses) faz só 2 consultas, não 24", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    const range = resolveDashboardPeriod({ kind: "year", year: 2026 }, NOW);

    await getRevenueSeries(range, TENANT);

    expect(financialEntry.findMany).toHaveBeenCalledTimes(2);
    for (const call of financialEntry.findMany.mock.calls) {
      expect(call[0].where).toMatchObject({ tenantId: TENANT });
    }
  });

  it("getCommercialSeries no ano inteiro faz só 1 consulta, não 24", async () => {
    client.findMany.mockResolvedValue([]);
    const range = resolveDashboardPeriod({ kind: "year", year: 2026 }, NOW);

    await getCommercialSeries(range, TENANT);

    expect(client.findMany).toHaveBeenCalledTimes(1);
    expect(client.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: TENANT }),
      }),
    );
  });
});
