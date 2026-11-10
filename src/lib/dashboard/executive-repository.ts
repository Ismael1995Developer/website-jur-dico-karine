/**
 * Camada executiva do Dashboard (ERP) — financeiro, comercial e séries
 * temporais, todos parametrizados pelo período global (mês/trimestre/ano).
 *
 * Reaproveita deliberadamente:
 * - `officeNetRevenueAmount`/`officeNetRevenuePaidAmount`
 *   (financeiro/office-revenue) para nunca contar como receita do escritório
 *   o que só transita: repasse ao cliente nem participação de parceiro;
 * - a mesma definição de "cliente ativo"/"processo ativo" já usada em
 *   `dashboard/repository.ts` e nas telas de Clientes/Processos.
 *
 * Conceitos financeiros (documentados aqui porque o sistema ainda não tem
 * um glossário formal — ver relatório da tarefa para o texto completo):
 * - Receita: soma de `officeNetRevenueAmount` de lançamentos tipo "receita"
 *   PAGOS dentro do período (regime de caixa — mesma base já usada em
 *   `computeDashboardFinance`, aqui parametrizada por período).
 * - Previsto: a mesma receita líquida, mas por COMPETÊNCIA (vencimento no
 *   período, paga ou não) — é o indicador que enxerga parcela de acordo
 *   futura; Receita continua sendo só o que entrou em caixa.
 * - Despesas: soma de lançamentos tipo "despesa" pagos dentro do período.
 * - Lucro = Receita - Despesas do período.
 * - Fluxo de caixa = a mesma Receita/Despesas apresentadas como
 *   entradas/saídas (não é um conceito calculado à parte — o sistema não
 *   distingue caixa de competência hoje).
 * - Valores a receber/a pagar: carteira aberta (snapshot atual, não
 *   recortado pelo período — é "o que falta receber/pagar agora").
 * - Saldo do período = Lucro do período.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { sumMoney } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";
import {
  expensePaidAmount,
  nonPartnerPayoutExpenseWhere,
  officeNetRevenueAmount,
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenueAmount,
  officeRevenueRelation,
  partnerShareAmount,
} from "@/lib/financeiro/office-revenue";
import {
  openBalanceWhere,
  sumOpenBalance,
} from "@/lib/financeiro/payment-where";
import { overdueDueDateLimit } from "@/lib/financeiro/entry-status";
import { dateKeyInSaoPaulo, toDateOnlyRange } from "./date";
import { tenantOrLegacy } from "./scope";
import {
  monthsInPeriod,
  resolveDashboardPeriod,
  type DashboardPeriodInput,
  type DashboardPeriodRange,
} from "./period";

export interface ExecutiveFinance {
  receita: number;
  despesas: number;
  lucro: number;
  fluxoCaixa: { entradas: number; saidas: number };
  aReceber: number;
  aPagar: number;
  saldo: number;
  vencido: number;
  receitaAnterior: number;
  /** Receita líquida do escritório que VENCE no período (paga ou não) —
   * competência, não caixa. É o indicador em que uma parcela de acordo de
   * outubro/2026 aparece ao selecionar outubro/2026. */
  previsto: number;
  /** Parte do previsto ainda não recebida e ainda não vencida. */
  previstoAReceber: number;
  /** Honorários brutos do período, antes dos parceiros. */
  brutoPrevisto: number;
  /** Participação dos advogados parceiros no período — só transita. */
  participacaoParceiros: number;
}

async function sumPaidReceita(
  range: { gte: Date; lt: Date },
  tenantId: string,
): Promise<number> {
  const rows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "receita",
      canceledAt: null,
      paidAt: range,
    },
    select: { amount: true, paidAmount: true, ...officeRevenueRelation },
  });
  return sumMoney(rows, officeNetRevenuePaidAmount);
}

async function sumPaidDespesa(
  range: { gte: Date; lt: Date },
  tenantId: string,
): Promise<number> {
  const rows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "despesa",
      canceledAt: null,
      paidAt: range,
      // Repasse a parceiro percentual já foi deduzido da receita.
      ...nonPartnerPayoutExpenseWhere,
    },
    select: { amount: true, paidAmount: true },
  });
  return sumMoney(rows, expensePaidAmount);
}

export async function computeExecutiveFinance(
  range: DashboardPeriodRange,
  tenantId: string,
): Promise<ExecutiveFinance> {
  // `paidAt`/`dueDate` são date-only: o mesmo período por dia civil.
  const currentPaid = toDateOnlyRange({ gte: range.start, lt: range.end });
  const previousPaid = toDateOnlyRange({
    gte: range.previousStart,
    lt: range.previousEnd,
  });

  const [
    receita,
    despesas,
    receitaAnterior,
    receitasAbertas,
    despesasAbertas,
    vencidas,
    previstasNoPeriodo,
  ] = await Promise.all([
    sumPaidReceita(currentPaid, tenantId),
    sumPaidDespesa(currentPaid, tenantId),
    sumPaidReceita(previousPaid, tenantId),
    // Em aberto inclui baixa parcial — conta só o saldo.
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
    // Inclui o saldo da despesa paga em parte, como no "a receber".
    sumOpenBalance({ tenantId, type: "despesa", canceledAt: null }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        ...openBalanceWhere(),
        // Dia civil do vencimento antes de hoje em SP (financeiro/entry-status).
        // Antes era `< agora`: um título que vence hoje (gravado ao meio-dia
        // de SP) já contava como vencido a partir das 12:00.
        dueDate: { lt: overdueDueDateLimit() },
      },
      select: {
        amount: true,
        paidAt: true,
        paidAmount: true,
        ...officeRevenueRelation,
      },
    }),
    // Competência do período: tudo que VENCE entre start e end, pago ou não.
    // Sem esta consulta, escolher "Outubro/2026" no seletor não mostrava nada
    // de um acordo cujas parcelas vencem lá — o financeiro só enxergava
    // pagamento (caixa) e carteira aberta (sem recorte de período).
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        dueDate: currentPaid,
      },
      select: {
        amount: true,
        paidAt: true,
        paidAmount: true,
        dueDate: true,
        ...officeRevenueRelation,
      },
    }),
  ]);

  const aReceber = sumMoney(receitasAbertas, officeNetRevenueOpenAmount);
  const vencido = sumMoney(vencidas, officeNetRevenueOpenAmount);
  const lucro = Math.round((receita - despesas) * 100) / 100;

  const previsto = sumMoney(previstasNoPeriodo, officeNetRevenueAmount);
  const previstoAReceber = sumMoney(
    previstasNoPeriodo,
    officeNetRevenueOpenAmount,
  );
  const brutoPrevisto = sumMoney(previstasNoPeriodo, officeRevenueAmount);
  const participacaoParceiros = sumMoney(
    previstasNoPeriodo,
    partnerShareAmount,
  );

  return {
    receita,
    despesas,
    lucro,
    fluxoCaixa: { entradas: receita, saidas: despesas },
    aReceber,
    aPagar: despesasAbertas,
    saldo: lucro,
    vencido,
    receitaAnterior,
    previsto,
    previstoAReceber,
    brutoPrevisto,
    participacaoParceiros,
  };
}

export interface ExecutiveCommercial {
  novosClientes: number;
  novosClientesAnterior: number;
  /** Clientes novos no período com origem rastreada no CRM (lead que virou
   * cliente) — a aproximação mais próxima de "contrato fechado" que o
   * sistema consegue sustentar hoje (não há um evento de "assinatura de
   * contrato" separado). Clientes cadastrados sem passar pelo funil do CRM
   * (indicação, walk-in, importação) não entram nesta contagem — só na de
   * "novos clientes". Ver limitação documentada no relatório da tarefa. */
  contratosFechados: number;
  contratosFechadosAnterior: number;
  clientesAtivos: number;
  /** Leads em EM_CONTATO ou QUALIFICADO (funil em andamento, nem novo nem
   * ganho/perdido) — snapshot atual, não recortado pelo período. */
  clientesEmNegociacao: number;
  processosAtivos: number;
  acordosFechados: number;
  /** Acordos com pelo menos uma parcela em aberto (sem baixa ou paga em
   * parte, não cancelada) — snapshot atual. */
  acordosAtivos: number;
  /** Atividade operacional CRIADA dentro do período selecionado — usada no
   * bloco "período selecionado" (Épico 05.1), para seguir o mesmo filtro
   * global em vez de ficar hardcoded no mês corrente. */
  atendimentos: number;
  processosCriados: number;
  acoesCriadas: number;
}

export async function computeExecutiveCommercial(
  range: DashboardPeriodRange,
  tenantId: string,
): Promise<ExecutiveCommercial> {
  const currentCreated = { gte: range.start, lt: range.end };
  // Processos e ações sem tenant (legado) são do escritório — ver scope.ts.
  const ownTenant = tenantOrLegacy(tenantId);
  const previousCreated = { gte: range.previousStart, lt: range.previousEnd };
  const convertedFilter = {
    convertedFromLeadId: { not: null },
  } satisfies Prisma.ClientWhereInput;

  const [
    novosClientes,
    novosClientesAnterior,
    contratosFechados,
    contratosFechadosAnterior,
    clientesAtivos,
    clientesEmNegociacao,
    processosAtivos,
    acordosFechados,
    acordosAtivos,
    atendimentos,
    processosCriados,
    acoesCriadas,
  ] = await Promise.all([
    prisma.client.count({ where: { tenantId, createdAt: currentCreated } }),
    prisma.client.count({ where: { tenantId, createdAt: previousCreated } }),
    prisma.client.count({
      where: { tenantId, createdAt: currentCreated, ...convertedFilter },
    }),
    prisma.client.count({
      where: { tenantId, createdAt: previousCreated, ...convertedFilter },
    }),
    prisma.client.count({ where: { tenantId, isActive: true } }),
    prisma.lead.count({
      where: {
        tenantId,
        status: { in: ["EM_CONTATO", "QUALIFICADO"] },
        isBot: false,
      },
    }),
    prisma.process.count({ where: { ...ownTenant, status: "em_andamento" } }),
    prisma.agreement.count({ where: { tenantId, createdAt: currentCreated } }),
    prisma.agreement.count({
      where: {
        tenantId,
        installments: {
          some: {
            financialEntry: { canceledAt: null, ...openBalanceWhere() },
          },
        },
      },
    }),
    prisma.attendance.count({ where: { tenantId, createdAt: currentCreated } }),
    prisma.process.count({
      where: { ...ownTenant, createdAt: currentCreated },
    }),
    prisma.legalAction.count({
      where: { ...ownTenant, createdAt: currentCreated },
    }),
  ]);

  return {
    novosClientes,
    novosClientesAnterior,
    contratosFechados,
    contratosFechadosAnterior,
    clientesAtivos,
    clientesEmNegociacao,
    processosAtivos,
    acordosFechados,
    acordosAtivos,
    atendimentos,
    processosCriados,
    acoesCriadas,
  };
}

export interface MonthlyFinancePoint {
  year: number;
  month: number;
  receita: number;
  despesas: number;
  saldo: number;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** [gte, lt) cobrindo TODOS os meses de uma série de uma vez — usado para
 * buscar as linhas em UMA consulta e agrupar por mês em memória, em vez de
 * uma consulta por mês (Épico 09.1: evitar fan-out de queries). */
function seriesBounds(months: { year: number; month: number }[]): {
  gte: Date;
  lt: Date;
} {
  const first = months[0];
  const last = months[months.length - 1];
  const nextMonth = last.month === 12 ? 1 : last.month + 1;
  const nextYear = last.month === 12 ? last.year + 1 : last.year;
  return {
    gte: new Date(`${monthKey(first.year, first.month)}-01T00:00:00-03:00`),
    lt: new Date(`${monthKey(nextYear, nextMonth)}-01T00:00:00-03:00`),
  };
}

/** Núcleo compartilhado por `getRevenueSeries` e `computeQuarterlyEstimate`:
 * 1 consulta cobrindo TODOS os meses pedidos (não 1 por mês), agrupada em
 * memória (Épico 09.1). */
async function fetchFinancePointsForMonths(
  months: { year: number; month: number }[],
  tenantId: string,
): Promise<MonthlyFinancePoint[]> {
  const bounds = toDateOnlyRange(seriesBounds(months));
  const [receitaRows, despesaRows] = await Promise.all([
    prisma.financialEntry.findMany({
      where: { tenantId, type: "receita", canceledAt: null, paidAt: bounds },
      select: {
        amount: true,
        paidAmount: true,
        paidAt: true,
        ...officeRevenueRelation,
      },
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "despesa",
        canceledAt: null,
        paidAt: bounds,
        ...nonPartnerPayoutExpenseWhere,
      },
      select: { amount: true, paidAmount: true, paidAt: true },
    }),
  ]);

  // Mês pelo DIA CIVIL da baixa (date-only), somado em centavos.
  const receitaByMonth = new Map<string, number>();
  for (const row of receitaRows) {
    const key = (dateOnlyKey(row.paidAt!) ?? "").slice(0, 7);
    receitaByMonth.set(
      key,
      (receitaByMonth.get(key) ?? 0) +
        Math.round(officeNetRevenuePaidAmount(row) * 100),
    );
  }
  const despesaByMonth = new Map<string, number>();
  for (const row of despesaRows) {
    const key = (dateOnlyKey(row.paidAt!) ?? "").slice(0, 7);
    despesaByMonth.set(
      key,
      (despesaByMonth.get(key) ?? 0) + Math.round(expensePaidAmount(row) * 100),
    );
  }

  return months.map(({ year, month }) => {
    const key = monthKey(year, month);
    const receita = receitaByMonth.get(key) ?? 0;
    const despesas = despesaByMonth.get(key) ?? 0;
    return {
      year,
      month,
      receita: receita / 100,
      despesas: despesas / 100,
      saldo: (receita - despesas) / 100,
    };
  });
}

/** Série mensal de receita/despesas/saldo cobrindo os meses do período
 * (12 no ano, 3 no trimestre, últimos 6 terminando no mês selecionado). */
export async function getRevenueSeries(
  range: DashboardPeriodRange,
  tenantId: string,
): Promise<MonthlyFinancePoint[]> {
  return fetchFinancePointsForMonths(monthsInPeriod(range), tenantId);
}

export interface MonthlyCommercialPoint {
  year: number;
  month: number;
  novosClientes: number;
  contratosFechados: number;
}

async function fetchCommercialPointsForMonths(
  months: { year: number; month: number }[],
  tenantId: string,
): Promise<MonthlyCommercialPoint[]> {
  const bounds = seriesBounds(months);
  const clients = await prisma.client.findMany({
    where: { tenantId, createdAt: bounds },
    select: { createdAt: true, convertedFromLeadId: true },
  });

  const novosByMonth = new Map<string, number>();
  const contratosByMonth = new Map<string, number>();
  for (const client of clients) {
    const key = dateKeyInSaoPaulo(client.createdAt).slice(0, 7);
    novosByMonth.set(key, (novosByMonth.get(key) ?? 0) + 1);
    if (client.convertedFromLeadId != null) {
      contratosByMonth.set(key, (contratosByMonth.get(key) ?? 0) + 1);
    }
  }

  return months.map(({ year, month }) => {
    const key = monthKey(year, month);
    return {
      year,
      month,
      novosClientes: novosByMonth.get(key) ?? 0,
      contratosFechados: contratosByMonth.get(key) ?? 0,
    };
  });
}

/** Mesma estratégia de `getRevenueSeries`: 1 consulta para o intervalo
 * inteiro, agrupada por mês em memória. */
export async function getCommercialSeries(
  range: DashboardPeriodRange,
  tenantId: string,
): Promise<MonthlyCommercialPoint[]> {
  return fetchCommercialPointsForMonths(monthsInPeriod(range), tenantId);
}

export interface QuarterlyEstimate {
  /** Sempre presente e explícito na UI — nunca apresentar como fato. */
  isEstimate: true;
  basedOnMonths: number;
  receitaMediaMensal: number;
  novosClientesMediaMensal: number;
  contratosFechadosMediaMensal: number;
  projecaoProximoMes: {
    receita: number;
    novosClientes: number;
    contratosFechados: number;
  };
}

/** Projeção simples e transparente: média dos últimos 3 meses FECHADOS
 * (não inclui o mês corrente, ainda em andamento) extrapolada para o
 * próximo mês. Sem modelo estatístico além da média — deliberadamente
 * simples (Épico 04.4: "não criar modelo preditivo complexo"). */
export async function computeQuarterlyEstimate(
  tenantId: string,
  now = new Date(),
): Promise<QuarterlyEstimate> {
  // eslint-disable-next-line no-restricted-syntax -- técnico: ano/mês corrente em São Paulo para o trimestre, não é data exibida.
  const [year, month] = now
    .toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
    .split("-")
    .map(Number);
  // Últimos 3 meses fechados = os 3 meses anteriores ao corrente.
  const months: { year: number; month: number }[] = [];
  let y = year;
  let m = month;
  for (let index = 0; index < 3; index += 1) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    months.unshift({ year: y, month: m });
  }

  const [financePoints, commercialPoints] = await Promise.all([
    fetchFinancePointsForMonths(months, tenantId),
    fetchCommercialPointsForMonths(months, tenantId),
  ]);

  const avg = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const receitaMediaMensal = avg(financePoints.map((p) => p.receita));
  const novosClientesMediaMensal = avg(
    commercialPoints.map((p) => p.novosClientes),
  );
  const contratosFechadosMediaMensal = avg(
    commercialPoints.map((p) => p.contratosFechados),
  );

  return {
    isEstimate: true,
    basedOnMonths: financePoints.length,
    receitaMediaMensal,
    novosClientesMediaMensal,
    contratosFechadosMediaMensal,
    projecaoProximoMes: {
      receita: receitaMediaMensal,
      novosClientes: novosClientesMediaMensal,
      contratosFechados: contratosFechadosMediaMensal,
    },
  };
}

export interface ExecutiveDashboardData {
  period: DashboardPeriodRange;
  finance: ExecutiveFinance;
  commercial: ExecutiveCommercial;
  revenueSeries: MonthlyFinancePoint[];
  commercialSeries: MonthlyCommercialPoint[];
  estimate: QuarterlyEstimate;
}

/** Ponto de entrada único da camada executiva — usado pela rota da API.
 * As 5 consultas rodam em paralelo (nenhuma depende do resultado da outra). */
export async function getExecutiveDashboard(
  input: DashboardPeriodInput,
  tenantId: string,
  now = new Date(),
): Promise<ExecutiveDashboardData> {
  const period = resolveDashboardPeriod(input, now);
  const [finance, commercial, revenueSeries, commercialSeries, estimate] =
    await Promise.all([
      computeExecutiveFinance(period, tenantId),
      computeExecutiveCommercial(period, tenantId),
      getRevenueSeries(period, tenantId),
      getCommercialSeries(period, tenantId),
      computeQuarterlyEstimate(tenantId, now),
    ]);
  return {
    period,
    finance,
    commercial,
    revenueSeries,
    commercialSeries,
    estimate,
  };
}
