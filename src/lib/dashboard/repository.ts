import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { dateOnlyRange, startOfDateOnlyDay } from "@/lib/datas";
import { computeDeadlineStatus } from "@/lib/processos/deadline-status";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { sumMoney } from "@/lib/money";
import {
  expensePaidAmount,
  nonPartnerPayoutExpenseWhere,
  officeNetRevenueAmount,
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenueRelation,
} from "@/lib/financeiro/office-revenue";
import {
  openBalanceWhere,
  sumOpenBalance,
} from "@/lib/financeiro/payment-where";
import {
  DASHBOARD_TIME_ZONE,
  dashboardPeriods,
  type DashboardPeriods,
} from "./date";
import type { DashboardData, DashboardFinance } from "./types";
import { tenantOrLegacy } from "./scope";
import { refreshGoogleShadowsIfStale } from "@/lib/agenda/google-pull";

/** Categorias de compromisso que não têm tabela própria (só AgendaEvent). */
const COMPROMISSO_CATEGORIES = new Set(["REUNIAO", "PERICIA", "OUTRO"]);

export interface AgendaEventCounts {
  prazosHoje: number;
  audienciasHoje: number;
  agendamentosHoje: number;
  compromissosHoje: number;
  prazos7dias: number;
  audiencias30dias: number;
}

/**
 * Conta os eventos da Agenda (criados aqui ou vindos do Google) por
 * categoria e janela. Função pura — o Dashboard contava só as tabelas de
 * prazo/audiência/agendamento, enquanto o link de cada card abre a Agenda,
 * que mostra também esses eventos: o número não batia com a lista.
 */
export function countAgendaEvents(
  rows: { category: string; start: Date }[],
  periods: Pick<
    DashboardPeriods,
    "todayStart" | "tomorrowStart" | "next7Start" | "next30Start"
  >,
): AgendaEventCounts {
  const counts: AgendaEventCounts = {
    prazosHoje: 0,
    audienciasHoje: 0,
    agendamentosHoje: 0,
    compromissosHoje: 0,
    prazos7dias: 0,
    audiencias30dias: 0,
  };
  for (const { category, start } of rows) {
    const t = start.getTime();
    if (t < periods.todayStart.getTime()) continue;
    const today = t < periods.tomorrowStart.getTime();
    const in7 = t < periods.next7Start.getTime();
    const in30 = t < periods.next30Start.getTime();
    if (category === "PRAZO") {
      if (today) counts.prazosHoje++;
      if (in7) counts.prazos7dias++;
    } else if (category === "AUDIENCIA") {
      if (today) counts.audienciasHoje++;
      if (in30) counts.audiencias30dias++;
    } else if (category === "AGENDAMENTO") {
      if (today) counts.agendamentosHoje++;
    } else if (COMPROMISSO_CATEGORIES.has(category) && today) {
      counts.compromissosHoje++;
    }
  }
  return counts;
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
  // `paidAt`/`dueDate` são DATE-ONLY (src/lib/datas.ts): o mês é recortado
  // por dia civil, como no Financeiro — a meia-noite de SP jogava o legado
  // gravado às 00:00Z do dia 1º no mês anterior e o Dashboard divergia.
  const paidThisMonth = dateOnlyRange(
    periods.monthStartKey,
    periods.monthEndKey,
  );
  // Receita própria do escritório: parcelas de acordo com repasse ao cliente
  // têm `amount` bruto (o valor do acordo) — só honorários + honorários
  // sucumbenciais contam como receita, e ainda descontada a participação dos
  // advogados parceiros (ver officeNetRevenueAmount). Por isso
  // aReceber/vencido usam findMany + redução em vez de aggregate (aggregate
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
    // Inclui o saldo da despesa paga em parte, como no "a receber".
    sumOpenBalance({ tenantId, type: "despesa", canceledAt: null }),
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
  const aReceber = sumMoney(receitasAbertas, officeNetRevenueOpenAmount);
  const recebido = sumMoney(receitasPagas, officeNetRevenuePaidAmount);
  const previstoMes = sumMoney(previstas, officeNetRevenueAmount);
  const despesaPaga = sumMoney(despesasPagas, expensePaidAmount);
  const vencido = sumMoney(vencidas, officeNetRevenueOpenAmount);
  return {
    aReceber,
    recebido,
    aPagar,
    saldo: Math.round((recebido - despesaPaga) * 100) / 100,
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
  // Prazo (Deadline.dueDate) e prazo de ação (LegalAction.dueDate) são
  // DATE-ONLY (src/lib/datas.ts): o dia civil começa à meia-noite UTC. A
  // faixa em meia-noite de SP (03:00Z) deixava o legado gravado às 00:00Z
  // FORA de "Prazos hoje" e DENTRO de "Prazos vencidos" — e o número não
  // batia com a lista da Agenda/Ações, que já usa o dia civil.
  const todayDateOnly = dateOnlyRange(periods.todayKey, periods.todayKey);
  const next7DateOnly = dateOnlyRange(periods.todayKey, periods.next7EndKey);
  const startOfTodayDateOnly = startOfDateOnlyDay(periods.todayKey);
  // Processos e ações sem tenant (legado) são do escritório — ver scope.ts.
  const ownTenant = tenantOrLegacy(tenantId);
  const activeAction = {
    stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
  } satisfies Prisma.LegalActionWhereInput;

  // Atualiza os eventos vindos do Google antes de contar (no máximo a cada
  // 5 min; nunca segura o Dashboard por mais de 4 s). Antes a leitura do
  // Google só acontecia quando alguém abria a tela Agenda.
  await refreshGoogleShadowsIfStale().catch(() => false);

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
    agendaEvents,
  ] = await Promise.all([
    prisma.client.count({ where: { tenantId, isActive: true } }),
    prisma.process.count({ where: { ...ownTenant, status: "em_andamento" } }),
    prisma.deadline.count({
      where: {
        process: ownTenant,
        completedAt: null,
        dueDate: next7DateOnly,
      },
    }),
    prisma.deadline.count({
      where: {
        process: ownTenant,
        completedAt: null,
        dueDate: { lt: startOfTodayDateOnly },
      },
    }),
    prisma.hearing.count({
      where: {
        process: ownTenant,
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
        process: ownTenant,
        completedAt: null,
        dueDate: { gte: startOfTodayDateOnly },
      },
      orderBy: { dueDate: "asc" },
      take: 6,
      include: { process: processSelect },
    }),
    prisma.hearing.findMany({
      where: {
        process: ownTenant,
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
      where: {
        process: ownTenant,
        completedAt: null,
        dueDate: todayDateOnly,
      },
    }),
    prisma.hearing.count({
      where: { process: ownTenant, status: "agendada", date: todayRange },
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
      where: { ...activeAction, ...ownTenant, dueDate: todayDateOnly },
    }),
    prisma.process.count({ where: { ...ownTenant, status: "pre_protocolo" } }),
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
    prisma.process.count({ where: { ...ownTenant, createdAt: monthRange } }),
    prisma.legalAction.count({
      where: { ...ownTenant, createdAt: monthRange },
    }),
    prisma.agreement.count({ where: { tenantId, createdAt: monthRange } }),
    // Eventos da Agenda (Reunião/Perícia/Outro criados aqui + os vindos do
    // Google) dos próximos 30 dias. O módulo de Agenda ainda não grava
    // `tenantId` nesses eventos — os sem tenant contam, como na tela Agenda.
    prisma.agendaEvent.findMany({
      where: {
        OR: [{ tenantId }, { tenantId: null }],
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { gte: periods.todayStart, lt: periods.next30Start },
      },
      select: { category: true, start: true },
    }),
  ]);
  const agenda = countAgendaEvents(agendaEvents, periods);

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
      prazos7dias: prazos7dias + agenda.prazos7dias,
      prazosVencidos,
      audienciasProximas: audienciasProximas + agenda.audiencias30dias,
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
      prazos: prazosHoje + agenda.prazosHoje,
      audiencias: audienciasHoje + agenda.audienciasHoje,
      atendimentos: atendimentosHoje,
      agendamentos: agendamentosHoje + agenda.agendamentosHoje,
      compromissos: agenda.compromissosHoje,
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
