import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { startOfDateOnlyDay } from "@/lib/datas";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  nonPartnerPayoutExpenseWhere,
  officeNetRevenueAmount,
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenueRelation,
} from "@/lib/financeiro/office-revenue";
import { openBalanceWhere } from "@/lib/financeiro/payment-where";
import {
  DASHBOARD_TIME_ZONE,
  dashboardPeriods,
  type DashboardPeriods,
} from "./date";
import type { DashboardData, DashboardFinance } from "./types";

async function sumAmount(
  where: Prisma.FinancialEntryWhereInput,
): Promise<number> {
  const result = await prisma.financialEntry.aggregate({
    _sum: { amount: true },
    where,
  });
  return decimalToNumber(result._sum.amount);
}

/**
 * Fase 1.2C — `tenantId` sempre o PRIMEIRO campo do `where`, nunca opcional:
 * cada chamada abaixo já garantia `type`/`paidAt`/`canceledAt` explicitamente,
 * agora soma `tenantId` da mesma forma. Nenhum cálculo de receita/despesa
 * (`officeRevenueAmount`/`officeRevenuePaidAmount`) foi alterado.
 */
export async function computeDashboardFinance(
  periods: DashboardPeriods,
  tenantId: string,
): Promise<DashboardFinance> {
  const paidThisMonth = {
    gte: periods.monthStart,
    lt: periods.nextMonthStart,
  };
  // Receita própria do escritório: parcelas de acordo com repasse ao cliente
  // têm `amount` bruto (o valor do acordo) — só honorários + honorários
  // sucumbenciais contam como receita, e ainda descontada a participação dos
  // advogados parceiros (ver officeNetRevenueAmount). Por isso
  // aReceber/vencido usam findMany + redução em vez de `sumAmount` (aggregate
  // não sabe distinguir bruto de receita real).
  const [
    receitasAbertas,
    receitasPagas,
    aPagar,
    despesasPagas,
    vencidas,
    previstas,
  ] = await Promise.all([
    // Em aberto inclui baixa parcial — conta só o saldo (ver reduce abaixo).
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        ...openBalanceWhere(),
      },
      select: {
        amount: true,
        paidAt: true,
        paidAmount: true,
        ...officeRevenueRelation,
      },
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        paidAt: paidThisMonth,
        canceledAt: null,
      },
      select: { amount: true, paidAmount: true, ...officeRevenueRelation },
    }),
    sumAmount({ tenantId, type: "despesa", paidAt: null, canceledAt: null }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "despesa",
        paidAt: paidThisMonth,
        canceledAt: null,
        // Repasse a parceiro percentual já saiu da receita — não volta
        // como despesa (seria a mesma saída contada duas vezes).
        ...nonPartnerPayoutExpenseWhere,
      },
      select: { amount: true, paidAmount: true },
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        ...openBalanceWhere(),
        // Vencido = dia civil do vencimento antes de hoje em SP — mesma regra
        // do status da linha (financeiro/entry-status), não a meia-noite de
        // SP em si (que marcava como vencido o legado gravado à 00:00Z hoje).
        dueDate: { lt: startOfDateOnlyDay(periods.todayKey) },
      },
      select: {
        amount: true,
        paidAt: true,
        paidAmount: true,
        ...officeRevenueRelation,
      },
    }),
    // Previsto do mês: tudo que VENCE no mês corrente, pago ou não — é o
    // indicador que enxerga parcela futura de acordo (os outros só olham
    // pagamento ou carteira inteira).
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        dueDate: paidThisMonth,
      },
      select: { amount: true, ...officeRevenueRelation },
    }),
  ]);
  const aReceber = receitasAbertas.reduce(
    (total, entry) => total + officeNetRevenueOpenAmount(entry),
    0,
  );
  const recebido = receitasPagas.reduce(
    (total, entry) => total + officeNetRevenuePaidAmount(entry),
    0,
  );
  const previstoMes = previstas.reduce(
    (total, entry) => total + officeNetRevenueAmount(entry),
    0,
  );
  const despesaPaga = despesasPagas.reduce(
    (total, entry) =>
      total +
      (decimalToNumberOrNull(entry.paidAmount) ??
        decimalToNumber(entry.amount)),
    0,
  );
  const vencido = vencidas.reduce(
    (total, entry) => total + officeNetRevenueOpenAmount(entry),
    0,
  );
  return {
    aReceber,
    recebido,
    aPagar,
    saldo: recebido - despesaPaga,
    vencido,
    previstoMes,
  };
}

const processSelect = {
  select: {
    processNumber: true,
    client: { select: { name: true } },
  },
} satisfies Prisma.ProcessDefaultArgs;

export async function getDashboard(
  tenantId: string,
  now = new Date(),
): Promise<DashboardData> {
  const periods = dashboardPeriods(now);
  const todayRange = {
    gte: periods.todayStart,
    lt: periods.tomorrowStart,
  };
  const monthRange = {
    gte: periods.monthStart,
    lt: periods.nextMonthStart,
  };
  const activeAction = {
    stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
  } satisfies Prisma.LegalActionWhereInput;

  const [
    clientesAtivos,
    processosAtivos,
    prazos7dias,
    prazosVencidos,
    audienciasProximas,
    leadsQuentes,
    agendamentosNovos,
    finance,
    prazos,
    audiencias,
    bookings,
    leads,
    prazosHoje,
    audienciasHoje,
    atendimentosHoje,
    agendamentosHoje,
    acoesHoje,
    protocolosPendentes,
    lembretesVencidos,
    mesClientes,
    mesAtendimentos,
    mesProcessos,
    mesAcoes,
    mesAcordos,
  ] = await Promise.all([
    prisma.client.count({ where: { tenantId, isActive: true } }),
    prisma.process.count({ where: { tenantId, status: "em_andamento" } }),
    prisma.deadline.count({
      where: {
        process: { tenantId },
        completedAt: null,
        dueDate: { gte: periods.todayStart, lt: periods.next7Start },
      },
    }),
    prisma.deadline.count({
      where: {
        process: { tenantId },
        completedAt: null,
        dueDate: { lt: periods.todayStart },
      },
    }),
    prisma.hearing.count({
      where: {
        process: { tenantId },
        status: "agendada",
        date: { gte: periods.todayStart, lt: periods.next30Start },
      },
    }),
    prisma.lead.count({
      where: { tenantId, temperature: "hot", isBot: false },
    }),
    prisma.booking.count({ where: { tenantId, status: "NOVO" } }),
    computeDashboardFinance(periods, tenantId),
    prisma.deadline.findMany({
      where: {
        process: { tenantId },
        completedAt: null,
        dueDate: { gte: periods.todayStart },
      },
      orderBy: { dueDate: "asc" },
      take: 6,
      include: { process: processSelect },
    }),
    prisma.hearing.findMany({
      where: {
        process: { tenantId },
        status: "agendada",
        date: { gte: periods.todayStart },
      },
      orderBy: { date: "asc" },
      take: 5,
      include: { process: processSelect },
    }),
    prisma.booking.findMany({
      where: { tenantId, status: "NOVO" },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.lead.findMany({
      where: { tenantId, temperature: "hot", isBot: false },
      orderBy: { lastSeenAt: "desc" },
      take: 5,
    }),
    prisma.deadline.count({
      where: { process: { tenantId }, completedAt: null, dueDate: todayRange },
    }),
    prisma.hearing.count({
      where: { process: { tenantId }, status: "agendada", date: todayRange },
    }),
    prisma.attendance.count({ where: { tenantId, createdAt: todayRange } }),
    prisma.booking.count({
      where: {
        tenantId,
        preferredDate: periods.todayKey,
        status: { in: ["NOVO", "CONFIRMADO"] },
      },
    }),
    prisma.legalAction.count({
      where: { ...activeAction, tenantId, dueDate: todayRange },
    }),
    prisma.process.count({ where: { tenantId, status: "pre_protocolo" } }),
    // Mesma definição de "vencido" de src/lib/reminders/repository.ts
    // (buildWhere com `overdue`): não resolvido e dueAt/snoozedUntil <= agora.
    prisma.entityReminder.count({
      where: {
        tenantId,
        status: { in: ["PENDING", "SNOOZED"] },
        OR: [
          { status: "PENDING", dueAt: { lte: now } },
          { status: "SNOOZED", snoozedUntil: { lte: now } },
        ],
      },
    }),
    prisma.client.count({ where: { tenantId, createdAt: monthRange } }),
    prisma.attendance.count({ where: { tenantId, createdAt: monthRange } }),
    prisma.process.count({ where: { tenantId, createdAt: monthRange } }),
    prisma.legalAction.count({ where: { tenantId, createdAt: monthRange } }),
    prisma.agreement.count({ where: { tenantId, createdAt: monthRange } }),
  ]);

  return {
    meta: {
      generatedAt: now.toISOString(),
      timeZone: DASHBOARD_TIME_ZONE,
      periods: {
        today: periods.todayKey,
        monthStart: periods.monthStartKey,
        monthEnd: periods.monthEndKey,
        next7End: periods.next7EndKey,
        next30End: periods.next30EndKey,
      },
    },
    kpis: {
      clientesAtivos,
      processosAtivos,
      prazos7dias,
      prazosVencidos,
      audienciasProximas,
      leadsQuentes,
      agendamentosNovos,
    },
    finance,
    proximosPrazos: prazos.map((deadline) => ({
      id: deadline.id,
      title: deadline.title,
      dueDate: deadline.dueDate.toISOString(),
      status: computeDeadlineStatus(
        deadline.dueDate,
        deadline.completedAt,
        now,
      ),
      processId: deadline.processId,
      processNumber: deadline.process.processNumber,
      clientName: deadline.process.client?.name ?? null,
    })),
    proximasAudiencias: audiencias.map((hearing) => ({
      id: hearing.id,
      date: hearing.date.toISOString(),
      type: hearing.type,
      processId: hearing.processId,
      processNumber: hearing.process.processNumber,
      clientName: hearing.process.client?.name ?? null,
    })),
    agendamentosRecentes: bookings.map((booking) => ({
      id: booking.id,
      clientName: booking.clientName,
      area: booking.area,
      preferredDate: booking.preferredDate,
      preferredTime: booking.preferredTime,
      createdAt: booking.createdAt.toISOString(),
    })),
    leadsQuentes: leads.map((lead) => ({
      id: lead.id,
      name: lead.name,
      temperature: lead.temperature,
      score: lead.score,
      area: lead.declaredArea ?? lead.inferredArea ?? null,
      lastSeenAt: lead.lastSeenAt.toISOString(),
    })),
    foco: {
      prazos: prazosHoje,
      audiencias: audienciasHoje,
      atendimentos: atendimentosHoje,
      agendamentos: agendamentosHoje,
      acoes: acoesHoje,
      protocolosPendentes,
      lembretesVencidos,
    },
    mes: {
      novosClientes: mesClientes,
      atendimentos: mesAtendimentos,
      recebido: finance.recebido,
      processos: mesProcessos,
      acoes: mesAcoes,
      acordos: mesAcordos,
    },
  };
}
