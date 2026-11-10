import { beforeEach, describe, expect, it, vi } from "vitest";
import { dashboardPeriods } from "./date";

const TENANT = "karine";

const financialEntry = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findMany: vi.fn(),
  fields: { amount: "FinancialEntry.amount" },
}));
const dashboardModels = vi.hoisted(() => ({
  client: { count: vi.fn() },
  process: { count: vi.fn() },
  deadline: { count: vi.fn(), findMany: vi.fn() },
  hearing: { count: vi.fn(), findMany: vi.fn() },
  lead: { count: vi.fn(), findMany: vi.fn() },
  booking: { count: vi.fn(), findMany: vi.fn() },
  attendance: { count: vi.fn() },
  legalAction: { count: vi.fn() },
  agreement: { count: vi.fn() },
  entityReminder: { count: vi.fn() },
  agendaEvent: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry, ...dashboardModels },
}));
const refreshGoogle = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/agenda/google-pull", () => ({
  refreshGoogleShadowsIfStale: refreshGoogle,
}));

import {
  computeDashboardFinance,
  countAgendaEvents,
  getDashboard,
} from "./repository";
import { startOfDateOnlyDay } from "@/lib/datas";

describe("computeDashboardFinance", () => {
  beforeEach(() => vi.clearAllMocks());

  it("separa carteira aberta, pagos no mês, saldo, recebíveis vencidos e previsto do mês", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([{ amount: 1_000, agreementInstallment: null }]) // receitasAbertas (aReceber)
      .mockResolvedValueOnce([
        { amount: 300, paidAmount: 280, agreementInstallment: null },
        { amount: 120, paidAmount: null, agreementInstallment: null },
      ]) // receitasPagas (recebido)
      .mockResolvedValueOnce([{ amount: 90, paidAmount: 80 }]) // despesasPagas
      .mockResolvedValueOnce([{ amount: 250, agreementInstallment: null }]) // vencidas
      .mockResolvedValueOnce([{ amount: 500, agreementInstallment: null }]); // previstas (previstoMes)
    financialEntry.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 400 } }) // aPagar: sem baixa
      .mockResolvedValueOnce({ _sum: { amount: null, paidAmount: null } }); // aPagar: parciais

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await expect(computeDashboardFinance(periods, TENANT)).resolves.toEqual({
      aReceber: 1_000,
      recebido: 400,
      aPagar: 400,
      saldo: 320,
      vencido: 250,
      previstoMes: 500,
    });

    expect(financialEntry.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          type: "receita",
          // Mês por DIA CIVIL (coluna date-only): meia-noite UTC, como no
          // Financeiro — o legado 00:00Z do dia 1º fica em agosto.
          paidAt: {
            gte: new Date("2026-08-01T00:00:00.000Z"),
            lt: new Date("2026-09-01T00:00:00.000Z"),
          },
        }),
      }),
    );
    expect(financialEntry.findMany).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          type: "receita",
          // Dia civil de hoje em SP (05/08) numa coluna date-only: meia-noite
          // UTC — o legado gravado à 00:00Z de hoje não conta como vencido.
          dueDate: { lt: new Date("2026-08-05T00:00:00.000Z") },
        }),
      }),
    );
    // Previsto do mês: por VENCIMENTO no mês corrente, pago ou não — é o que
    // faz uma parcela de acordo futura aparecer antes de ser recebida.
    expect(financialEntry.findMany).toHaveBeenNthCalledWith(
      5,
      expect.objectContaining({
        where: expect.objectContaining({
          type: "receita",
          dueDate: {
            gte: new Date("2026-08-01T00:00:00.000Z"),
            lt: new Date("2026-09-01T00:00:00.000Z"),
          },
        }),
      }),
    );
  });

  it("a receber e vencido incluem o saldo da baixa parcial (não o valor cheio)", async () => {
    const partial = {
      amount: 1_000,
      paidAt: new Date("2026-08-01T15:00:00.000Z"),
      paidAmount: 400,
      agreementInstallment: null,
    };
    financialEntry.findMany
      .mockResolvedValueOnce([
        partial,
        {
          amount: 200,
          paidAt: null,
          paidAmount: null,
          agreementInstallment: null,
        },
      ]) // receitasAbertas
      .mockResolvedValueOnce([]) // receitasPagas
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([partial]) // vencidas
      .mockResolvedValueOnce([]); // previstas
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    const result = await computeDashboardFinance(periods, TENANT);

    expect(result.aReceber).toBe(800);
    expect(result.vencido).toBe(600);
    const openBalance = {
      OR: [
        { paidAt: null },
        {
          paidAt: { not: null },
          paidAmount: { lt: "FinancialEntry.amount" },
        },
      ],
    };
    expect(financialEntry.findMany.mock.calls[0][0].where).toMatchObject(
      openBalance,
    );
    expect(financialEntry.findMany.mock.calls[3][0].where).toMatchObject(
      openBalance,
    );
  });

  it("a pagar soma o saldo da despesa paga em parte (não o valor cheio)", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 1_000 } }) // sem baixa
      .mockResolvedValueOnce({ _sum: { amount: 3_000, paidAmount: 1_200 } }); // parciais

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    const result = await computeDashboardFinance(periods, TENANT);

    expect(result.aPagar).toBe(2_800);
    expect(financialEntry.aggregate).toHaveBeenNthCalledWith(1, {
      _sum: { amount: true },
      where: {
        tenantId: TENANT,
        type: "despesa",
        canceledAt: null,
        paidAt: null,
      },
    });
    expect(financialEntry.aggregate).toHaveBeenNthCalledWith(2, {
      _sum: { amount: true, paidAmount: true },
      where: {
        tenantId: TENANT,
        type: "despesa",
        canceledAt: null,
        paidAt: { not: null },
        paidAmount: { lt: "FinancialEntry.amount" },
      },
    });
  });

  it("Fase 1.2C: toda query (findMany + aggregate) é filtrada por tenantId", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await computeDashboardFinance(periods, TENANT);

    for (const call of financialEntry.findMany.mock.calls) {
      expect(call[0].where).toMatchObject({ tenantId: TENANT });
    }
    expect(financialEntry.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: TENANT }),
      }),
    );
  });

  it("parcela de acordo com repasse ao cliente conta só honorários+sucumbência como receita, nunca o valor bruto", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        // aReceber: acordo de R$30.000 com R$9.000 de honorários — receita
        // real é R$9.000, nunca os R$30.000 brutos.
        {
          amount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ])
      .mockResolvedValueOnce([
        // recebido: mesma regra, agora com sucumbência também.
        {
          amount: 30_000,
          paidAmount: 30_000,
          agreementInstallment: {
            feeAmount: 9_000,
            succumbencyFeeAmount: 1_000,
          },
        },
      ])
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([]) // vencidas
      .mockResolvedValueOnce([
        // previstas: mesma parcela de acordo vencendo no mês — previstoMes
        // também respeita a regra (nunca o bruto).
        {
          amount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ]);
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await expect(computeDashboardFinance(periods, TENANT)).resolves.toEqual({
      aReceber: 9_000,
      recebido: 10_000,
      aPagar: 0,
      saldo: 10_000,
      vencido: 0,
      previstoMes: 9_000,
    });
  });
});

describe("getDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    financialEntry.findMany.mockResolvedValue([]);
    dashboardModels.deadline.findMany.mockResolvedValue([]);
    dashboardModels.hearing.findMany.mockResolvedValue([]);
    dashboardModels.lead.findMany.mockResolvedValue([]);
    dashboardModels.booking.findMany.mockResolvedValue([]);
    dashboardModels.agendaEvent.findMany.mockResolvedValue([]);
  });

  it("usa as mesmas regras dos módulos e limita hoje/mês nos dois lados", async () => {
    dashboardModels.client.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4);
    dashboardModels.process.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(18)
      .mockResolvedValueOnce(5);
    dashboardModels.entityReminder.count.mockResolvedValueOnce(19);
    dashboardModels.deadline.count
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(6);
    dashboardModels.hearing.count
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(9);
    dashboardModels.lead.count.mockResolvedValue(10);
    dashboardModels.booking.count
      .mockResolvedValueOnce(11)
      .mockResolvedValueOnce(12);
    dashboardModels.attendance.count
      .mockResolvedValueOnce(13)
      .mockResolvedValueOnce(14);
    dashboardModels.legalAction.count
      .mockResolvedValueOnce(15)
      .mockResolvedValueOnce(16);
    dashboardModels.agreement.count.mockResolvedValue(17);

    const now = new Date("2026-08-05T15:00:00.000Z");
    const periods = dashboardPeriods(now);
    const result = await getDashboard(TENANT, now);

    expect(result.kpis).toEqual({
      clientesAtivos: 3,
      processosAtivos: 2,
      prazos7dias: 7,
      prazosVencidos: 1,
      audienciasProximas: 8,
      leadsQuentes: 10,
      agendamentosNovos: 11,
    });
    expect(result.foco).toEqual({
      prazos: 6,
      audiencias: 9,
      atendimentos: 13,
      agendamentos: 12,
      compromissos: 0,
      acoes: 15,
      protocolosPendentes: 18,
      lembretesVencidos: 19,
    });
    expect(result.mes).toMatchObject({
      novosClientes: 4,
      atendimentos: 14,
      processos: 5,
      acoes: 16,
      acordos: 17,
    });
    expect(dashboardModels.deadline.count).toHaveBeenNthCalledWith(1, {
      where: {
        // Processo legado sem tenant é do escritório (scope.ts).
        process: { OR: [{ tenantId: TENANT }, { tenantId: null }] },
        completedAt: null,
        // Prazo é date-only: recorte por dia civil (meia-noite UTC), não
        // pela meia-noite de SP — senão o legado 00:00Z de hoje caía fora.
        dueDate: {
          gte: new Date("2026-08-05T00:00:00.000Z"),
          lt: new Date("2026-08-12T00:00:00.000Z"),
        },
      },
    });
    expect(dashboardModels.deadline.count).toHaveBeenNthCalledWith(2, {
      where: {
        // Processo legado sem tenant é do escritório (scope.ts).
        process: { OR: [{ tenantId: TENANT }, { tenantId: null }] },
        completedAt: null,
        dueDate: { lt: startOfDateOnlyDay("2026-08-05") },
      },
    });
    expect(refreshGoogle).toHaveBeenCalledTimes(1);
    expect(dashboardModels.attendance.count).toHaveBeenNthCalledWith(1, {
      where: {
        tenantId: TENANT,
        createdAt: { gte: periods.todayStart, lt: periods.tomorrowStart },
      },
    });
    expect(dashboardModels.lead.count).toHaveBeenCalledWith({
      where: { tenantId: TENANT, temperature: "hot", isBot: false },
    });
  });
});

describe("countAgendaEvents — eventos da Agenda (inclusive Google) no Dashboard", () => {
  const periods = dashboardPeriods(new Date("2026-11-05T15:00:00.000Z"));
  const at = (iso: string) => new Date(iso);

  it("separa por categoria e janela; ignora o que já passou", () => {
    const counts = countAgendaEvents(
      [
        { category: "AUDIENCIA", start: at("2026-11-05T17:00:00.000Z") }, // hoje
        { category: "AUDIENCIA", start: at("2026-11-20T17:00:00.000Z") }, // 30d
        { category: "PRAZO", start: at("2026-11-05T15:00:00.000Z") }, // hoje
        { category: "PRAZO", start: at("2026-11-10T15:00:00.000Z") }, // 7d
        { category: "REUNIAO", start: at("2026-11-05T20:00:00.000Z") }, // hoje
        { category: "PERICIA", start: at("2026-11-06T13:00:00.000Z") }, // amanhã
        { category: "AGENDAMENTO", start: at("2026-11-05T12:00:00.000Z") }, // hoje
        { category: "REUNIAO", start: at("2026-11-05T02:00:00.000Z") }, // ontem 23h SP
      ],
      periods,
    );
    expect(counts).toEqual({
      prazosHoje: 1,
      audienciasHoje: 1,
      agendamentosHoje: 1,
      compromissosHoje: 1,
      prazos7dias: 2,
      audiencias30dias: 2,
    });
  });

  it("soma nos cards do Dashboard", async () => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    financialEntry.findMany.mockResolvedValue([]);
    for (const model of Object.values(dashboardModels)) {
      if ("count" in model) model.count.mockResolvedValue(0);
      if ("findMany" in model) model.findMany.mockResolvedValue([]);
    }
    dashboardModels.agendaEvent.findMany.mockResolvedValue([
      { category: "AUDIENCIA", start: at("2026-11-05T17:00:00.000Z") },
      { category: "REUNIAO", start: at("2026-11-05T20:00:00.000Z") },
    ]);
    const result = await getDashboard(
      TENANT,
      new Date("2026-11-05T15:00:00.000Z"),
    );
    expect(result.foco.audiencias).toBe(1);
    expect(result.foco.compromissos).toBe(1);
    expect(result.kpis.audienciasProximas).toBe(1);
    expect(
      dashboardModels.agendaEvent.findMany.mock.calls[0][0].where,
    ).toMatchObject({
      OR: [{ tenantId: TENANT }, { tenantId: null }],
      status: { notIn: ["CONCLUIDO", "CANCELADO"] },
    });
  });
});
