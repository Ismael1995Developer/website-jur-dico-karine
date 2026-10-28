/**
 * Agregações da Rentabilidade — todas as consultas financeiras passam por
 * `splitOfficeRevenue`/`officeRevenueAmount` (nunca o `amount` bruto de uma
 * parcela de acordo). Segue o mesmo padrão já usado em
 * `src/lib/dashboard/executive-repository.ts`: busca as linhas do período
 * numa consulta e reduz em memória (Prisma não sabe fazer SUM condicional
 * por honorários/sucumbência vs. bruto) — aceitável no volume de dados de
 * um escritório deste porte; ver Épico 40 no relatório final sobre quando
 * isso deixaria de valer.
 *
 * "Contratos fechados" aqui usa `Contract.signedAt` (evento real de
 * assinatura) — diferente do proxy mais antigo em `executive-repository.ts`
 * (`Client.convertedFromLeadId != null`), que existia porque o model
 * Contract ainda não existia. Os dois números podem legitimamente divergir:
 * o do Dashboard mede "clientes novos com origem rastreada no CRM", o daqui
 * mede "contratos efetivamente assinados".
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  nonPartnerPayoutExpenseWhere,
  officeRevenueRelation,
  paidFraction,
  partnerShareAmount,
  type RevenueEntryLike,
} from "@/lib/financeiro/office-revenue";
import { partnerShareOnInstallment } from "@/lib/parceiros/agreement-share";
import {
  monthsInRentabilidadePeriod,
  type RentabilidadePeriodRange,
} from "./period";
import { toDateOnlyRange } from "@/lib/dashboard/date";
import { dateOnlyKey } from "@/lib/datas";
import type { MarketingChannel } from "@/lib/marketing/channels";
import { MARKETING_CHANNELS, isPaidChannel } from "@/lib/marketing/channels";
import {
  calculateAverageLTV,
  calculateAverageTicket,
  calculateCAC,
  calculateCPL,
  calculateMargin,
  calculatePercentReceived,
  calculateResult,
  calculateROAS,
} from "./calculations";
import type {
  AcquisitionFunnelStep,
  ChannelPerformanceRow,
  ClientProfitabilityDetail,
  ClientProfitabilityRow,
  DataQualityDTO,
  LeadSourceRow,
  MetaCampaignPerformanceRow,
  ProcessProfitabilityDetail,
  ProcessProfitabilityRow,
  ProfitabilitySummaryDTO,
  RentabilidadeFilters,
  RevenueSeriesPoint,
  RevenueSplit,
} from "./types";

/** Período do módulo (meia-noite de SP, certo para `createdAt`/`signedAt`)
 * aplicado a colunas DATE-ONLY (`paidAt`/`dueDate`): por dia civil, como no
 * Financeiro e no Dashboard (ver `toDateOnlyRange`). */
function dateOnlyPeriod(range: { start: Date; end: Date }): {
  gte: Date;
  lt: Date;
} {
  return toDateOnlyRange({ gte: range.start, lt: range.end });
}

/* ------------------------------ core helpers ----------------------------- */

type RevenueEntryForSplit = RevenueEntryLike & {
  paidAmount: Prisma.Decimal | null;
  category: string | null;
};

const HONORARIOS_CATEGORIES = new Set([
  "honorarios_contratuais",
  "honorarios_exito",
]);
// "sucumbenciais" é a chave legada usada por parcelas de acordo antigas —
// mantida aqui para não perder o histórico já gravado com ela.
const SUCUMBENCIA_CATEGORIES = new Set([
  "honorarios_sucumbenciais",
  "sucumbenciais",
]);

/** Receita real de UM lançamento, já separada em honorários/sucumbência/
 * outras. Nunca usa o `amount` bruto de uma parcela de acordo com repasse —
 * a mesma regra de `officeNetRevenuePaidAmount`, só que itemizada.
 *
 * `honorarios`/`sucumbencia` são BRUTOS (o que o acordo destina ao
 * escritório); `parceiros` é a fatia dos advogados parceiros e `total` já
 * vem líquido dela — rentabilidade, resultado e margem só podem enxergar o
 * que realmente fica no escritório. */
function splitOfficeRevenue(entry: RevenueEntryForSplit): RevenueSplit {
  if (entry.agreementInstallment) {
    // Parcela paga em parte conta na proporção paga (o saldo segue a receber).
    const fraction = paidFraction(entry);
    const honorarios =
      decimalToNumber(entry.agreementInstallment.feeAmount) * fraction;
    const sucumbencia =
      decimalToNumber(entry.agreementInstallment.succumbencyFeeAmount) *
      fraction;
    const parceiros = partnerShareAmount(entry) * fraction;
    return {
      honorarios,
      sucumbencia,
      outras: 0,
      parceiros,
      total: Math.max(0, honorarios + sucumbencia - parceiros),
    };
  }
  const amount =
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount);
  if (entry.category && HONORARIOS_CATEGORIES.has(entry.category)) {
    return {
      honorarios: amount,
      sucumbencia: 0,
      outras: 0,
      parceiros: 0,
      total: amount,
    };
  }
  if (entry.category && SUCUMBENCIA_CATEGORIES.has(entry.category)) {
    return {
      honorarios: 0,
      sucumbencia: amount,
      outras: 0,
      parceiros: 0,
      total: amount,
    };
  }
  return {
    honorarios: 0,
    sucumbencia: 0,
    outras: amount,
    parceiros: 0,
    total: amount,
  };
}

function sumSplits(splits: RevenueSplit[]): RevenueSplit {
  return splits.reduce(
    (acc, s) => ({
      honorarios: acc.honorarios + s.honorarios,
      sucumbencia: acc.sucumbencia + s.sucumbencia,
      outras: acc.outras + s.outras,
      parceiros: acc.parceiros + s.parceiros,
      total: acc.total + s.total,
    }),
    { honorarios: 0, sucumbencia: 0, outras: 0, parceiros: 0, total: 0 },
  );
}

function sumExpenseAmount(entry: {
  amount: Prisma.Decimal;
  paidAmount: Prisma.Decimal | null;
}): number {
  return (
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount)
  );
}

const revenueSelect = {
  amount: true,
  paidAmount: true,
  paidAt: true,
  category: true,
  clientId: true,
  processId: true,
  ...officeRevenueRelation,
} satisfies Prisma.FinancialEntrySelect;

const expenseSelect = {
  amount: true,
  paidAmount: true,
  paidAt: true,
  category: true,
  clientId: true,
  processId: true,
} satisfies Prisma.FinancialEntrySelect;

/**
 * Filtro de processo (tenant/área/responsável/cliente/processo) — aplicado
 * tanto em queries de FinancialEntry (via `process: {...}`) quanto em
 * queries diretas de Process. `tenantId` SEMPRE presente (nunca opcional
 * como os demais filtros) — este é o helper mais reaproveitado do arquivo,
 * então é o ponto de maior alavancagem para fechar o gap de tenant.
 */
function processFilter(
  filters: RentabilidadeFilters,
  tenantId: string,
): Prisma.ProcessWhereInput {
  const where: Prisma.ProcessWhereInput = { tenantId };
  if (filters.area) where.area = filters.area;
  if (filters.responsibleId) where.responsibleLawyerId = filters.responsibleId;
  if (filters.processId) where.id = filters.processId;
  if (filters.clientId) where.clientId = filters.clientId;
  return where;
}

/** LTV real (lifetime) de clientes — TODA a receita já paga, sem recorte de
 * período (Épico 09: "valor acumulado... durante todo o relacionamento").
 * Deliberadamente separado de `fetchPeriodEntries`: o filtro de período
 * global da tela vale para as métricas "no período", mas LTV/LTVA não
 * existe "de agosto" — é sempre a vida inteira do cliente. `clientIds`
 * omitido = carteira inteira (usado no LTV médio da Visão Geral). */
async function getLifetimeRevenueByClient(
  tenantId: string,
  clientIds?: number[],
): Promise<Map<number, number>> {
  if (clientIds && clientIds.length === 0) return new Map();
  const rows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "receita",
      canceledAt: null,
      paidAt: { not: null },
      clientId: clientIds ? { in: clientIds } : { not: null },
    },
    select: revenueSelect,
  });
  const map = new Map<number, number>();
  for (const row of rows) {
    if (row.clientId == null) continue;
    map.set(
      row.clientId,
      (map.get(row.clientId) ?? 0) + splitOfficeRevenue(row).total,
    );
  }
  return map;
}

async function fetchPeriodEntries(
  range: RentabilidadePeriodRange,
  filters: RentabilidadeFilters,
  tenantId: string,
): Promise<{
  receita: (RevenueEntryForSplit & {
    clientId: number | null;
    processId: number | null;
    paidAt: Date | null;
  })[];
  despesa: {
    amount: Prisma.Decimal;
    paidAmount: Prisma.Decimal | null;
    paidAt: Date | null;
    clientId: number | null;
    processId: number | null;
    category: string | null;
  }[];
}> {
  const paidAt = dateOnlyPeriod(range);
  // IMPORTANTE: `process` só entra no `where` quando existe um filtro de
  // NEGÓCIO de processo (área/responsável/processId/clientId) — como é uma
  // relação OPCIONAL (FinancialEntry.processId pode ser null, ex.: despesa
  // administrativa), exigi-la incondicionalmente excluiria por engano todo
  // lançamento sem processo vinculado. O isolamento de tenant em si já está
  // garantido pelo `tenantId` direto abaixo (FinancialEntry é TENANT
  // DIRETO) — não depende deste relacionamento.
  const hasProcessFilter = Boolean(
    filters.area ||
      filters.responsibleId ||
      filters.processId ||
      filters.clientId,
  );
  const process = hasProcessFilter
    ? processFilter(filters, tenantId)
    : undefined;
  const clientWhere: Prisma.FinancialEntryWhereInput = filters.clientId
    ? { clientId: filters.clientId }
    : {};

  const [receita, despesa] = await Promise.all([
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        paidAt,
        ...clientWhere,
        ...(process ? { process } : {}),
      },
      select: revenueSelect,
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "despesa",
        canceledAt: null,
        paidAt,
        ...clientWhere,
        ...(process ? { process } : {}),
        // Repasse a parceiro percentual já foi deduzido da receita
        // (`splitOfficeRevenue`) — contar também como despesa seria a mesma
        // saída duas vezes, derrubando resultado e margem sem motivo.
        ...nonPartnerPayoutExpenseWhere,
      },
      select: expenseSelect,
    }),
  ]);

  return { receita, despesa };
}

/** Gasto real sincronizado da Meta no período — única fonte para o canal
 * META_ADS (Épico 21: nunca somado a partir de MarketingInvestment, que a
 * Meta nunca escreve).
 *
 * Fase 1.2C: `MarketingCampaignInsight` é HERDA — 2 saltos até o tenant
 * (`campaign.adAccount.tenantId`, ver docs/legispro/TENANT_CONTEXT.md). */
async function getMetaSpendInPeriod(
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<number> {
  const agg = await prisma.marketingCampaignInsight.aggregate({
    _sum: { spend: true },
    where: {
      platform: "META",
      date: { gte: range.start, lt: range.end },
      campaign: { adAccount: { tenantId } },
    },
  });
  return decimalToNumber(agg._sum.spend);
}

/* --------------------------------- resumo -------------------------------- */

export async function getProfitabilitySummary(
  range: RentabilidadePeriodRange,
  filters: RentabilidadeFilters,
  tenantId: string,
): Promise<ProfitabilitySummaryDTO> {
  const [
    { receita, despesa },
    previousReceita,
    contratosFechados,
    contratosAnterior,
    novosClientes,
    novosClientesAnterior,
    allAgreementInstallments,
    investimentoMarketing,
    lifetimeRevenueByClient,
    metaSpend,
  ] = await Promise.all([
    fetchPeriodEntries(range, filters, tenantId),
    fetchPeriodEntries(
      { ...range, start: range.previousStart, end: range.previousEnd },
      filters,
      tenantId,
    ).then((r) => sumSplits(r.receita.map(splitOfficeRevenue)).total),
    prisma.contract.count({
      where: { tenantId, signedAt: { gte: range.start, lt: range.end } },
    }),
    prisma.contract.count({
      where: {
        tenantId,
        signedAt: { gte: range.previousStart, lt: range.previousEnd },
      },
    }),
    prisma.client.count({
      where: { tenantId, createdAt: { gte: range.start, lt: range.end } },
    }),
    prisma.client.count({
      where: {
        tenantId,
        createdAt: { gte: range.previousStart, lt: range.previousEnd },
      },
    }),
    prisma.agreementInstallment.findMany({
      where: {
        agreement: { tenantId },
        financialEntry: {
          canceledAt: null,
          dueDate: dateOnlyPeriod(range),
        },
      },
      select: {
        feeAmount: true,
        succumbencyFeeAmount: true,
        financialEntry: {
          select: { paidAt: true, amount: true, paidAmount: true },
        },
        agreement: {
          select: {
            process: {
              select: {
                partnerLawyers: {
                  select: {
                    participationType: true,
                    percentage: true,
                    includeSuccumbency: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.marketingInvestment.aggregate({
      _sum: { amount: true },
      where: {
        tenantId,
        startDate: { lt: range.end },
        endDate: { gte: range.start },
      },
    }),
    getLifetimeRevenueByClient(tenantId),
    getMetaSpendInPeriod(range, tenantId),
  ]);

  const revenueSplit = sumSplits(receita.map(splitOfficeRevenue));
  const despesasTotal = despesa.reduce((s, e) => s + sumExpenseAmount(e), 0);
  const resultado = calculateResult(revenueSplit.total, despesasTotal);

  const honorariosPrevisto = allAgreementInstallments.reduce(
    (s, i) => s + decimalToNumber(i.feeAmount),
    0,
  );
  // Recebido na proporção paga: parcela paga em parte deixa o saldo em
  // "previsto - recebido" (o a receber dos blocos abaixo).
  const receivedFraction = (
    installment: (typeof allAgreementInstallments)[number],
  ) =>
    installment.financialEntry.paidAt
      ? paidFraction(installment.financialEntry)
      : 0;
  const honorariosRecebidoPrevisto = allAgreementInstallments.reduce(
    (s, i) => s + decimalToNumber(i.feeAmount) * receivedFraction(i),
    0,
  );
  const sucumbenciaPrevisto = allAgreementInstallments.reduce(
    (s, i) => s + decimalToNumber(i.succumbencyFeeAmount),
    0,
  );
  const sucumbenciaRecebidoPrevisto = allAgreementInstallments.reduce(
    (s, i) => s + decimalToNumber(i.succumbencyFeeAmount) * receivedFraction(i),
    0,
  );

  // Participação dos parceiros sobre os honorários que VENCEM no período
  // (competência) — o par "previsto x repassado" dos blocos de honorários e
  // sucumbência, para o escritório enxergar quanto do previsto é dele.
  const partnerShareOf = (
    installment: (typeof allAgreementInstallments)[number],
  ) =>
    partnerShareOnInstallment(
      decimalToNumber(installment.feeAmount),
      decimalToNumber(installment.succumbencyFeeAmount),
      (installment.agreement.process?.partnerLawyers ?? []).map((partner) => ({
        participationType: partner.participationType,
        percentage: decimalToNumberOrNull(partner.percentage),
        includeSuccumbency: partner.includeSuccumbency,
      })),
    );
  const parceirosPrevisto = allAgreementInstallments.reduce(
    (s, i) => s + partnerShareOf(i),
    0,
  );
  const parceirosRecebido = allAgreementInstallments.reduce(
    (s, i) => s + partnerShareOf(i) * receivedFraction(i),
    0,
  );

  // Investimento total = lançamentos manuais + gasto real sincronizado da
  // Meta (Épico 21: soma direto de MarketingCampaignInsight, nunca duplica —
  // a Meta nunca escreve em MarketingInvestment).
  const investimento =
    decimalToNumber(investimentoMarketing._sum.amount) + metaSpend;

  return {
    period: range,
    receita: revenueSplit.total,
    receitaAnterior: previousReceita,
    despesas: despesasTotal,
    resultado,
    margem: calculateMargin(revenueSplit.total, resultado),
    honorariosRecebidos: revenueSplit.honorarios,
    sucumbenciaRecebida: revenueSplit.sucumbencia,
    ticketMedioContrato: calculateAverageTicket(
      revenueSplit.total,
      contratosFechados,
    ),
    // LTV médio da CARTEIRA INTEIRA (lifetime, não recortado pelo período —
    // Épico 09), não dos clientes ativos só neste período.
    ltvMedio: calculateAverageLTV(Array.from(lifetimeRevenueByClient.values())),
    novosClientes,
    novosClientesAnterior,
    contratosFechados,
    contratosFechadosAnterior: contratosAnterior,
    cac: investimento > 0 ? calculateCAC(investimento, novosClientes) : null,
    cpl: null, // calculado na aba Marketing (precisa de leads por canal); aqui ficaria ambíguo sem canal
    investimentoMarketing: investimento,
    roas: calculateROAS(revenueSplit.total, investimento),
    honorarios: {
      previsto: honorariosPrevisto,
      recebido: honorariosRecebidoPrevisto,
      percentual: calculatePercentReceived(
        honorariosRecebidoPrevisto,
        honorariosPrevisto,
      ),
    },
    sucumbencia: {
      previsto: sucumbenciaPrevisto,
      recebido: sucumbenciaRecebidoPrevisto,
      percentual: calculatePercentReceived(
        sucumbenciaRecebidoPrevisto,
        sucumbenciaPrevisto,
      ),
    },
    parceiros: {
      previsto: parceirosPrevisto,
      recebido: parceirosRecebido,
      percentual: calculatePercentReceived(
        parceirosRecebido,
        parceirosPrevisto,
      ),
    },
    receitaBruta:
      revenueSplit.honorarios + revenueSplit.sucumbencia + revenueSplit.outras,
    participacaoParceiros: revenueSplit.parceiros,
  };
}

/* ------------------------------ série mensal ------------------------------ */

/** Receita/despesas/resultado por mês cobrindo o período (Épico 14: gráfico
 * "Receita ao longo do tempo"). Genérico o bastante para período
 * personalizado (ver `monthsInRentabilidadePeriod`), ao contrário da série
 * do Dashboard executivo, que só cobre mês/trimestre/ano. */
export async function getRevenueSeries(
  range: RentabilidadePeriodRange,
  filters: RentabilidadeFilters,
  tenantId: string,
): Promise<RevenueSeriesPoint[]> {
  const months = monthsInRentabilidadePeriod(range);
  if (months.length === 0) return [];
  const first = months[0];
  const last = months[months.length - 1];
  const nextMonth = last.month === 12 ? 1 : last.month + 1;
  const nextYear = last.month === 12 ? last.year + 1 : last.year;
  const seriesRange: RentabilidadePeriodRange = {
    ...range,
    start: new Date(
      `${first.year}-${String(first.month).padStart(2, "0")}-01T00:00:00-03:00`,
    ),
    end: new Date(
      `${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00-03:00`,
    ),
  };

  const { receita, despesa } = await fetchPeriodEntries(
    seriesRange,
    filters,
    tenantId,
  );

  const monthKey = (year: number, month: number) =>
    `${year}-${String(month).padStart(2, "0")}`;

  const receitaByMonth = new Map<string, RevenueSplit>();
  for (const entry of receita) {
    if (entry.paidAt == null) continue;
    const key = (dateOnlyKey(entry.paidAt) ?? "").slice(0, 7);
    const split = splitOfficeRevenue(entry);
    const current = receitaByMonth.get(key) ?? {
      honorarios: 0,
      sucumbencia: 0,
      outras: 0,
      parceiros: 0,
      total: 0,
    };
    receitaByMonth.set(key, {
      honorarios: current.honorarios + split.honorarios,
      sucumbencia: current.sucumbencia + split.sucumbencia,
      outras: current.outras + split.outras,
      parceiros: current.parceiros + split.parceiros,
      total: current.total + split.total,
    });
  }
  const despesaByMonth = new Map<string, number>();
  for (const entry of despesa) {
    if (entry.paidAt == null) continue;
    const key = (dateOnlyKey(entry.paidAt) ?? "").slice(0, 7);
    despesaByMonth.set(
      key,
      (despesaByMonth.get(key) ?? 0) + sumExpenseAmount(entry),
    );
  }

  return months.map(({ year, month }) => {
    const key = monthKey(year, month);
    const split = receitaByMonth.get(key) ?? {
      honorarios: 0,
      sucumbencia: 0,
      outras: 0,
      parceiros: 0,
      total: 0,
    };
    const despesas = despesaByMonth.get(key) ?? 0;
    return {
      year,
      month,
      honorarios: split.honorarios,
      sucumbencia: split.sucumbencia,
      receita: split.total,
      despesas,
      resultado: calculateResult(split.total, despesas),
    };
  });
}

/* -------------------------------- clientes -------------------------------- */

export async function getClientProfitability(
  range: RentabilidadePeriodRange,
  filters: RentabilidadeFilters,
  tenantId: string,
): Promise<ClientProfitabilityRow[]> {
  const { receita, despesa } = await fetchPeriodEntries(
    range,
    filters,
    tenantId,
  );

  const clientIds = new Set<number>();
  for (const e of receita) if (e.clientId != null) clientIds.add(e.clientId);
  for (const e of despesa) if (e.clientId != null) clientIds.add(e.clientId);
  if (clientIds.size === 0) return [];

  // Defesa em profundidade (Fase 1.2C): `clientIds` já vem só de linhas
  // filtradas por tenantId acima, mas o `where` explícito aqui garante que
  // um refactor futuro em `fetchPeriodEntries` não abra uma brecha silenciosa.
  const clients = await prisma.client.findMany({
    where: { id: { in: Array.from(clientIds) }, tenantId },
    select: {
      id: true,
      name: true,
      acquisitionChannel: true,
      convertedFromLeadId: true,
      _count: { select: { contracts: true, processes: true } },
    },
  });
  const leadSources = await prisma.lead.findMany({
    where: {
      tenantId,
      id: {
        in: clients
          .map((c) => c.convertedFromLeadId)
          .filter((id): id is number => id != null),
      },
    },
    select: { id: true, source: true },
  });
  const leadSourceById = new Map(leadSources.map((l) => [l.id, l.source]));
  const lifetimeRevenueByClient = await getLifetimeRevenueByClient(
    tenantId,
    Array.from(clientIds),
  );

  const rows: ClientProfitabilityRow[] = [];
  for (const client of clients) {
    const clientReceita = receita.filter((e) => e.clientId === client.id);
    const clientDespesa = despesa.filter((e) => e.clientId === client.id);
    const split = sumSplits(clientReceita.map(splitOfficeRevenue));
    const despesasTotal = clientDespesa.reduce(
      (s, e) => s + sumExpenseAmount(e),
      0,
    );
    const lastReceita = clientReceita
      .map((e) => e.paidAt)
      .filter((d): d is Date => d != null)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const origem =
      client.convertedFromLeadId != null
        ? ((leadSourceById.get(
            client.convertedFromLeadId,
          ) as MarketingChannel | null) ?? null)
        : ((client.acquisitionChannel as MarketingChannel | null) ?? null);

    rows.push({
      clientId: client.id,
      clientName: client.name,
      contracts: client._count.contracts,
      processes: client._count.processes,
      receita: split.total,
      honorarios: split.honorarios,
      sucumbencia: split.sucumbencia,
      despesas: despesasTotal,
      resultado: calculateResult(split.total, despesasTotal),
      ticketMedio: calculateAverageTicket(
        split.total,
        Math.max(client._count.contracts, 1),
      ),
      ltva: lifetimeRevenueByClient.get(client.id) ?? 0,
      origem,
      ultimaReceitaEm: lastReceita ? lastReceita.toISOString() : null,
    });
  }

  const filtered = filters.channel
    ? rows.filter((row) => row.origem === filters.channel)
    : rows;
  return filtered.sort((a, b) => b.receita - a.receita);
}

/** Fase 1.2C — IDOR corrigido: antes buscava `clientId` cru, sem checar
 * tenant (`findUnique`). Agora `findFirst({ id, tenantId })` — um clientId
 * de outro tenant nunca mais chega a montar o detalhamento. */
export async function getClientProfitabilityDetail(
  clientId: number,
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<ClientProfitabilityDetail | null> {
  const client = await prisma.client.findFirst({
    where: { id: clientId, tenantId },
    select: {
      id: true,
      name: true,
      acquisitionChannel: true,
      referredBy: true,
      convertedFromLeadId: true,
      createdAt: true,
      _count: { select: { contracts: true, processes: true } },
    },
  });
  if (!client) return null;

  const lead = client.convertedFromLeadId
    ? await prisma.lead.findFirst({
        where: { id: client.convertedFromLeadId, tenantId },
        select: { source: true, utm: true, firstSeenAt: true },
      })
    : null;
  let campaign: string | null = null;
  if (lead?.utm) {
    try {
      campaign =
        (JSON.parse(lead.utm) as Record<string, string>).utm_campaign ?? null;
    } catch {
      campaign = null;
    }
  }

  const [receitaRows, despesaRows, processes, agreements] = await Promise.all([
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        clientId,
        type: "receita",
        canceledAt: null,
        paidAt: dateOnlyPeriod(range),
      },
      select: { ...revenueSelect, description: true },
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        clientId,
        type: "despesa",
        canceledAt: null,
        paidAt: dateOnlyPeriod(range),
        ...nonPartnerPayoutExpenseWhere,
      },
      select: { ...expenseSelect, description: true },
    }),
    prisma.process.findMany({
      where: { tenantId, clientId },
      select: { id: true, processNumber: true },
    }),
    prisma.agreement.findMany({
      where: { tenantId, clientId },
      select: {
        id: true,
        agreementNumber: true,
        installments: {
          select: {
            feeAmount: true,
            succumbencyFeeAmount: true,
            baseAmount: true,
            adjustmentAmount: true,
            discountAmount: true,
          },
        },
      },
    }),
  ]);

  const receitaTotal = sumSplits(receitaRows.map(splitOfficeRevenue));
  const despesasTotal = despesaRows.reduce(
    (s, e) => s + sumExpenseAmount(e),
    0,
  );

  const despesasCustas = despesaRows
    .filter((e) => e.category === "custas_processuais")
    .reduce((s, e) => s + sumExpenseAmount(e), 0);
  const despesasAdmin = despesaRows
    .filter(
      (e) =>
        e.category && ["salarios", "aluguel", "impostos"].includes(e.category),
    )
    .reduce((s, e) => s + sumExpenseAmount(e), 0);
  const despesasOutras = despesasTotal - despesasCustas - despesasAdmin;

  const processRows = await Promise.all(
    processes.map(async (p) => {
      const [pr, pd] = await Promise.all([
        prisma.financialEntry.findMany({
          where: {
            tenantId,
            processId: p.id,
            type: "receita",
            canceledAt: null,
            paidAt: dateOnlyPeriod(range),
          },
          select: revenueSelect,
        }),
        prisma.financialEntry.findMany({
          where: {
            tenantId,
            processId: p.id,
            type: "despesa",
            canceledAt: null,
            paidAt: dateOnlyPeriod(range),
            ...nonPartnerPayoutExpenseWhere,
          },
          select: expenseSelect,
        }),
      ]);
      const split = sumSplits(pr.map(splitOfficeRevenue));
      const despesa = pd.reduce((s, e) => s + sumExpenseAmount(e), 0);
      return {
        processId: p.id,
        processNumber: p.processNumber,
        receita: split.total,
        despesa,
        resultado: calculateResult(split.total, despesa),
      };
    }),
  );

  const historico = [
    ...receitaRows.map((e) => ({
      date: e.paidAt,
      type: "receita" as const,
      description: e.description,
      amount: splitOfficeRevenue(e).total,
    })),
    ...despesaRows.map((e) => ({
      date: e.paidAt,
      type: "despesa" as const,
      description: e.description,
      amount: sumExpenseAmount(e),
    })),
  ]
    .filter((e): e is typeof e & { date: Date } => e.date != null)
    .map((e) => ({ ...e, date: e.date.toISOString() }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    clientId: client.id,
    clientName: client.name,
    resumo: {
      receitaTotal: receitaTotal.total,
      resultado: calculateResult(receitaTotal.total, despesasTotal),
      ltva:
        (await getLifetimeRevenueByClient(tenantId, [clientId])).get(
          clientId,
        ) ?? 0,
      ticketMedio: calculateAverageTicket(
        receitaTotal.total,
        Math.max(client._count.contracts, 1),
      ),
      contratos: client._count.contracts,
      processos: client._count.processes,
    },
    origem: {
      channel:
        (lead?.source as MarketingChannel | null) ??
        (client.acquisitionChannel as MarketingChannel | null) ??
        null,
      campaign,
      leadId: client.convertedFromLeadId,
      acquiredAt:
        lead?.firstSeenAt?.toISOString() ?? client.createdAt.toISOString(),
    },
    receitas: receitaTotal,
    despesas: {
      custas: despesasCustas,
      administrativas: despesasAdmin,
      outras: despesasOutras,
      total: despesasTotal,
    },
    processos: processRows,
    acordos: agreements.map((a) => {
      const totals = a.installments.reduce(
        (acc, i) => {
          const gross =
            decimalToNumber(i.baseAmount) +
            decimalToNumber(i.adjustmentAmount) -
            decimalToNumber(i.discountAmount);
          const fee = decimalToNumber(i.feeAmount);
          const succ = decimalToNumber(i.succumbencyFeeAmount);
          return {
            honorarios: acc.honorarios + fee,
            sucumbencia: acc.sucumbencia + succ,
            valorCliente: acc.valorCliente + Math.max(0, gross - fee),
          };
        },
        { honorarios: 0, sucumbencia: 0, valorCliente: 0 },
      );
      return {
        agreementId: a.id,
        agreementNumber: a.agreementNumber,
        ...totals,
      };
    }),
    historico,
  };
}

/* -------------------------------- processos -------------------------------- */

export async function getProcessProfitability(
  range: RentabilidadePeriodRange,
  filters: RentabilidadeFilters,
  tenantId: string,
): Promise<ProcessProfitabilityRow[]> {
  const { receita, despesa } = await fetchPeriodEntries(
    range,
    filters,
    tenantId,
  );
  const processIds = new Set<number>();
  for (const e of receita) if (e.processId != null) processIds.add(e.processId);
  for (const e of despesa) if (e.processId != null) processIds.add(e.processId);
  if (processIds.size === 0) return [];

  // Defesa em profundidade — mesma justificativa de getClientProfitability.
  const processes = await prisma.process.findMany({
    where: { id: { in: Array.from(processIds) }, tenantId },
    select: {
      id: true,
      processNumber: true,
      area: true,
      status: true,
      clientId: true,
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
    },
  });

  return processes
    .map((p) => {
      const pr = receita.filter((e) => e.processId === p.id);
      const pd = despesa.filter((e) => e.processId === p.id);
      const split = sumSplits(pr.map(splitOfficeRevenue));
      const despesaTotal = pd.reduce((s, e) => s + sumExpenseAmount(e), 0);
      const resultado = calculateResult(split.total, despesaTotal);
      return {
        processId: p.id,
        processNumber: p.processNumber,
        clientId: p.clientId,
        clientName: p.client.name,
        area: p.area,
        responsibleName: p.responsibleLawyer?.name ?? null,
        receita: split.total,
        honorarios: split.honorarios,
        sucumbencia: split.sucumbencia,
        despesas: despesaTotal,
        resultado,
        margem: calculateMargin(split.total, resultado),
        status: p.status,
      };
    })
    .sort((a, b) => b.resultado - a.resultado);
}

/** Fase 1.2C — IDOR corrigido: `findFirst({ id, tenantId })`, antes
 * `findUnique({ id })` cru. */
export async function getProcessProfitabilityDetail(
  processId: number,
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<ProcessProfitabilityDetail | null> {
  const process = await prisma.process.findFirst({
    where: { id: processId, tenantId },
    select: {
      id: true,
      processNumber: true,
      area: true,
      status: true,
      claimValue: true,
      clientId: true,
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
    },
  });
  if (!process) return null;

  const [receita, despesa, installments, receipts] = await Promise.all([
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        processId,
        type: "receita",
        canceledAt: null,
        paidAt: dateOnlyPeriod(range),
      },
      select: revenueSelect,
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        processId,
        type: "despesa",
        canceledAt: null,
        paidAt: dateOnlyPeriod(range),
        ...nonPartnerPayoutExpenseWhere,
      },
      select: expenseSelect,
    }),
    prisma.agreementInstallment.findMany({
      where: {
        agreement: { processId, tenantId },
        financialEntry: { canceledAt: null },
      },
      select: {
        feeAmount: true,
        succumbencyFeeAmount: true,
        baseAmount: true,
        adjustmentAmount: true,
        discountAmount: true,
      },
    }),
    prisma.clientCaseReceipt.findMany({
      // ClientCaseReceipt HERDA tenant via client, não via process. processId
      // já é tenant-safe (findFirst acima), mas o filtro explícito aqui é
      // defesa em profundidade (Fase 1.2C) contra um refactor futuro que
      // troque a origem do processId.
      where: {
        processId,
        client: { tenantId },
        canceledAt: null,
        paidAt: { not: null },
      },
      select: { amount: true },
    }),
  ]);

  const split = sumSplits(receita.map(splitOfficeRevenue));
  const despesaTotal = despesa.reduce((s, e) => s + sumExpenseAmount(e), 0);
  const resultado = calculateResult(split.total, despesaTotal);
  const agreementsValue = installments.reduce(
    (s, i) =>
      s +
      decimalToNumber(i.baseAmount) +
      decimalToNumber(i.adjustmentAmount) -
      decimalToNumber(i.discountAmount),
    0,
  );
  const clientReceived = receipts.reduce(
    (s, r) => s + decimalToNumber(r.amount),
    0,
  );

  return {
    processId: process.id,
    processNumber: process.processNumber,
    clientId: process.clientId,
    clientName: process.client.name,
    area: process.area,
    responsibleName: process.responsibleLawyer?.name ?? null,
    receita: split.total,
    honorarios: split.honorarios,
    sucumbencia: split.sucumbencia,
    despesas: despesaTotal,
    resultado,
    margem: calculateMargin(split.total, resultado),
    status: process.status,
    claimValue: process.claimValue ? decimalToNumber(process.claimValue) : null,
    agreementsValue,
    honorariosPrevisto: installments.reduce(
      (s, i) => s + decimalToNumber(i.feeAmount),
      0,
    ),
    sucumbenciaPrevisto: installments.reduce(
      (s, i) => s + decimalToNumber(i.succumbencyFeeAmount),
      0,
    ),
    clientReceived,
  };
}

/* -------------------------------- marketing -------------------------------- */

export async function getChannelPerformance(
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<ChannelPerformanceRow[]> {
  const [
    investments,
    leadsByChannel,
    clientsByChannel,
    receitaRows,
    metaSpend,
  ] = await Promise.all([
    prisma.marketingInvestment.groupBy({
      by: ["channel"],
      _sum: { amount: true },
      where: {
        tenantId,
        startDate: { lt: range.end },
        endDate: { gte: range.start },
      },
    }),
    prisma.lead.groupBy({
      by: ["source"],
      _count: { _all: true },
      where: {
        tenantId,
        isBot: false,
        firstSeenAt: { gte: range.start, lt: range.end },
      },
    }),
    prisma.client.findMany({
      where: { tenantId, createdAt: { gte: range.start, lt: range.end } },
      select: {
        id: true,
        acquisitionChannel: true,
        convertedFromLeadId: true,
      },
    }),
    prisma.financialEntry.findMany({
      where: {
        tenantId,
        type: "receita",
        canceledAt: null,
        paidAt: dateOnlyPeriod(range),
        clientId: { not: null },
      },
      select: revenueSelect,
    }),
    getMetaSpendInPeriod(range, tenantId),
  ]);

  const leadIds = clientsByChannel
    .map((c) => c.convertedFromLeadId)
    .filter((id): id is number => id != null);
  const leadSources = leadIds.length
    ? await prisma.lead.findMany({
        where: { id: { in: leadIds }, tenantId },
        select: { id: true, source: true },
      })
    : [];
  const leadSourceById = new Map(leadSources.map((l) => [l.id, l.source]));

  const contractsByClient = await prisma.contract.findMany({
    where: { tenantId, signedAt: { gte: range.start, lt: range.end } },
    select: { clientId: true },
  });

  const revenueByClient = new Map<number, number>();
  for (const entry of receitaRows) {
    if (entry.clientId == null) continue;
    const split = splitOfficeRevenue(entry);
    revenueByClient.set(
      entry.clientId,
      (revenueByClient.get(entry.clientId) ?? 0) + split.total,
    );
  }

  const investmentByChannel = new Map(
    investments.map((i) => [i.channel, decimalToNumber(i._sum.amount)]),
  );
  // Gasto real da Meta soma no canal META_ADS — nunca duplicado com
  // MarketingInvestment (Épico 21: a Meta nunca escreve lá).
  investmentByChannel.set(
    "META_ADS",
    (investmentByChannel.get("META_ADS") ?? 0) + metaSpend,
  );
  const leadCountByChannel = new Map(
    leadsByChannel.map((l) => [l.source ?? "OUTRO", l._count._all]),
  );

  const channelClients = new Map<string, number[]>();
  for (const client of clientsByChannel) {
    const channel =
      client.convertedFromLeadId != null
        ? (leadSourceById.get(client.convertedFromLeadId) ?? "OUTRO")
        : (client.acquisitionChannel ?? "MANUAL");
    const list = channelClients.get(channel) ?? [];
    list.push(client.id);
    channelClients.set(channel, list);
  }
  const contractsByClientId = new Set(contractsByClient.map((c) => c.clientId));
  const lifetimeRevenueByClient = await getLifetimeRevenueByClient(
    tenantId,
    clientsByChannel.map((c) => c.id),
  );

  return MARKETING_CHANNELS.map((channel) => {
    const investimento = investmentByChannel.get(channel) ?? 0;
    const leads = leadCountByChannel.get(channel) ?? 0;
    const clientIds = channelClients.get(channel) ?? [];
    const receita = clientIds.reduce(
      (s, id) => s + (revenueByClient.get(id) ?? 0),
      0,
    );
    const contratos = clientIds.filter((id) =>
      contractsByClientId.has(id),
    ).length;
    // CPL/CAC/ROAS só existem para canal pago (Épico 22) — um investimento
    // lançado por engano contra um canal orgânico/indicação não inventa uma
    // métrica que não faz sentido para ele.
    const paid = isPaidChannel(channel);
    return {
      channel,
      investimento,
      leads,
      cpl: paid ? calculateCPL(investimento, leads) : null,
      clientes: clientIds.length,
      // Só faz sentido "custo de aquisição" quando há investimento
      // lançado para o canal — 0 clientes de graça, e sim "não rastreado".
      cac:
        paid && investimento > 0
          ? calculateCAC(investimento, clientIds.length)
          : null,
      contratos,
      conversao: leads > 0 ? (clientIds.length / leads) * 100 : null,
      receita,
      roas: paid ? calculateROAS(receita, investimento) : null,
      // Lifetime (Épico 09), não recortado pelo período — mesmo clientIds
      // (quem virou cliente por este canal neste período), mas o valor
      // somado é a vida inteira desses clientes, não só o período.
      ltvMedio: calculateAverageLTV(
        clientIds.map((id) => lifetimeRevenueByClient.get(id) ?? 0),
      ),
    };
  }).filter((row) => row.investimento > 0 || row.leads > 0 || row.clientes > 0);
}

export async function listMarketingChannelOptions(): Promise<
  MarketingChannel[]
> {
  return [...MARKETING_CHANNELS];
}

/* -------------------------- campanhas Meta (Épico 26) ----------------------- */

/**
 * Tenta casar `Lead.utm.utm_campaign` com `externalCampaignId` (ou, em
 * fallback, o nome da campanha, case-insensitive) — só funciona se a conta
 * de anúncios/URLs de destino usarem UTM de campanha consistente com a
 * Meta. Não inventa atribuição por coincidência de datas (Épico 28).
 */
export async function getMetaCampaignPerformance(
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<MetaCampaignPerformanceRow[]> {
  const campaigns = await prisma.marketingCampaign.findMany({
    where: { platform: "META", adAccount: { tenantId } },
    select: {
      id: true,
      externalCampaignId: true,
      name: true,
      status: true,
      effectiveStatus: true,
    },
  });
  if (!campaigns.length) return [];
  const campaignIds = campaigns.map((c) => c.id);

  const insights = await prisma.marketingCampaignInsight.groupBy({
    by: ["campaignId"],
    _sum: {
      spend: true,
      impressions: true,
      reach: true,
      clicks: true,
      leads: true,
    },
    where: {
      platform: "META",
      campaignId: { in: campaignIds },
      // Defesa em profundidade: campaignIds já vem só de campanhas do
      // tenant (query acima), mas o where explícito evita que um refactor
      // futuro abra uma brecha silenciosa.
      campaign: { adAccount: { tenantId } },
      date: { gte: range.start, lt: range.end },
    },
  });
  const insightByCampaignId = new Map(insights.map((i) => [i.campaignId, i]));

  const leadsWithUtm = await prisma.lead.findMany({
    where: {
      tenantId,
      isBot: false,
      firstSeenAt: { gte: range.start, lt: range.end },
      utm: { not: null },
    },
    select: { id: true, utm: true },
  });

  const leadIdsByCampaignId = new Map<number, number[]>();
  let anyMatch = false;
  for (const lead of leadsWithUtm) {
    let utmCampaign = "";
    try {
      const parsed = JSON.parse(lead.utm ?? "{}") as Record<string, string>;
      utmCampaign = (parsed.utm_campaign ?? "").trim().toLowerCase();
    } catch {
      continue;
    }
    if (!utmCampaign) continue;
    const match = campaigns.find(
      (c) =>
        c.externalCampaignId.toLowerCase() === utmCampaign ||
        c.name.trim().toLowerCase() === utmCampaign,
    );
    if (!match) continue;
    anyMatch = true;
    const list = leadIdsByCampaignId.get(match.id) ?? [];
    list.push(lead.id);
    leadIdsByCampaignId.set(match.id, list);
  }

  const allLeadIds = Array.from(leadIdsByCampaignId.values()).flat();
  const clients = allLeadIds.length
    ? await prisma.client.findMany({
        where: { tenantId, convertedFromLeadId: { in: allLeadIds } },
        select: { id: true, convertedFromLeadId: true },
      })
    : [];
  const clientIdByLeadId = new Map(
    clients.map((c) => [c.convertedFromLeadId as number, c.id]),
  );
  const clientIds = clients.map((c) => c.id);

  const [contracts, receitaRows] = await Promise.all([
    clientIds.length
      ? prisma.contract.findMany({
          where: {
            tenantId,
            clientId: { in: clientIds },
            signedAt: { gte: range.start, lt: range.end },
          },
          select: { clientId: true },
        })
      : Promise.resolve([]),
    clientIds.length
      ? prisma.financialEntry.findMany({
          where: {
            tenantId,
            type: "receita",
            canceledAt: null,
            paidAt: dateOnlyPeriod(range),
            clientId: { in: clientIds },
          },
          select: revenueSelect,
        })
      : Promise.resolve([]),
  ]);
  const contractedClientIds = new Set(contracts.map((c) => c.clientId));
  const revenueByClient = new Map<number, number>();
  for (const entry of receitaRows) {
    if (entry.clientId == null) continue;
    revenueByClient.set(
      entry.clientId,
      (revenueByClient.get(entry.clientId) ?? 0) +
        splitOfficeRevenue(entry).total,
    );
  }

  return campaigns
    .map((c): MetaCampaignPerformanceRow => {
      const agg = insightByCampaignId.get(c.id);
      const investimento = decimalToNumber(agg?._sum.spend ?? null);
      const leadIds = leadIdsByCampaignId.get(c.id) ?? [];
      const clientIdsForCampaign = leadIds
        .map((id) => clientIdByLeadId.get(id))
        .filter((id): id is number => id != null);
      const receita = clientIdsForCampaign.reduce(
        (s, id) => s + (revenueByClient.get(id) ?? 0),
        0,
      );
      const contratos = clientIdsForCampaign.filter((id) =>
        contractedClientIds.has(id),
      ).length;
      return {
        campaignId: c.id,
        externalCampaignId: c.externalCampaignId,
        name: c.name,
        status: c.status,
        effectiveStatus: c.effectiveStatus,
        investimento,
        impressoes: agg?._sum.impressions ?? 0,
        alcance: agg?._sum.reach ?? 0,
        cliques: agg?._sum.clicks ?? 0,
        leadsMeta: agg?._sum.leads ?? 0,
        // CPL usa o lead count da própria Meta — não depende de casar UTM.
        cpl: calculateCPL(investimento, agg?._sum.leads ?? 0),
        leadsCrm: anyMatch ? leadIds.length : null,
        clientes: anyMatch ? clientIdsForCampaign.length : null,
        contratos: anyMatch ? contratos : null,
        receita: anyMatch ? receita : null,
        cac:
          anyMatch && investimento > 0
            ? calculateCAC(investimento, clientIdsForCampaign.length)
            : null,
        roas: anyMatch ? calculateROAS(receita, investimento) : null,
        atribuicaoDisponivel: anyMatch,
      };
    })
    .filter((row) => row.investimento > 0 || row.leadsMeta > 0)
    .sort((a, b) => b.investimento - a.investimento);
}

/* ------------------------------ origem dos leads ---------------------------- */

export async function getLeadSourcePerformance(
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<LeadSourceRow[]> {
  const leads = await prisma.lead.findMany({
    where: {
      tenantId,
      isBot: false,
      firstSeenAt: { gte: range.start, lt: range.end },
    },
    select: { id: true, source: true, temperature: true },
  });

  const clients = await prisma.client.findMany({
    where: { tenantId, createdAt: { gte: range.start, lt: range.end } },
    select: { id: true, acquisitionChannel: true, convertedFromLeadId: true },
  });
  const leadIds = clients
    .map((c) => c.convertedFromLeadId)
    .filter((id): id is number => id != null);
  const convertedLeadSources = leadIds.length
    ? await prisma.lead.findMany({
        where: { id: { in: leadIds }, tenantId },
        select: { id: true, source: true },
      })
    : [];
  const leadSourceById = new Map(
    convertedLeadSources.map((l) => [l.id, l.source]),
  );

  const contracts = await prisma.contract.findMany({
    where: { tenantId, signedAt: { gte: range.start, lt: range.end } },
    select: { clientId: true },
  });
  const contractedClientIds = new Set(contracts.map((c) => c.clientId));

  const receitaRows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "receita",
      canceledAt: null,
      paidAt: dateOnlyPeriod(range),
      clientId: { not: null },
    },
    select: revenueSelect,
  });
  const revenueByClient = new Map<number, number>();
  for (const entry of receitaRows) {
    if (entry.clientId == null) continue;
    revenueByClient.set(
      entry.clientId,
      (revenueByClient.get(entry.clientId) ?? 0) +
        splitOfficeRevenue(entry).total,
    );
  }
  const lifetimeRevenueByClient = await getLifetimeRevenueByClient(
    tenantId,
    clients.map((c) => c.id),
  );

  return MARKETING_CHANNELS.map((channel) => {
    const channelLeads = leads.filter((l) => (l.source ?? "OUTRO") === channel);
    const channelClients = clients.filter((c) => {
      const source =
        c.convertedFromLeadId != null
          ? (leadSourceById.get(c.convertedFromLeadId) ?? "OUTRO")
          : (c.acquisitionChannel ?? "MANUAL");
      return source === channel;
    });
    const receita = channelClients.reduce(
      (s, c) => s + (revenueByClient.get(c.id) ?? 0),
      0,
    );
    return {
      channel,
      leads: channelLeads.length,
      quentes: channelLeads.filter((l) => l.temperature === "hot").length,
      mornos: channelLeads.filter((l) => l.temperature === "warm").length,
      frios: channelLeads.filter((l) => l.temperature === "cold").length,
      clientes: channelClients.length,
      contratos: channelClients.filter((c) => contractedClientIds.has(c.id))
        .length,
      conversao:
        channelLeads.length > 0
          ? (channelClients.length / channelLeads.length) * 100
          : null,
      receita,
      // Lifetime (Épico 09) — não recortado pelo período.
      ltv: calculateAverageLTV(
        channelClients.map((c) => lifetimeRevenueByClient.get(c.id) ?? 0),
      ),
    };
  }).filter((row) => row.leads > 0 || row.clientes > 0);
}

/* ---------------------------------- funil ----------------------------------- */

export async function getAcquisitionFunnel(
  range: RentabilidadePeriodRange,
  tenantId: string,
): Promise<AcquisitionFunnelStep[]> {
  const [leadsTotal, leadsQualified, clientsFromLeads] = await Promise.all([
    prisma.lead.count({
      where: {
        tenantId,
        isBot: false,
        firstSeenAt: { gte: range.start, lt: range.end },
      },
    }),
    prisma.lead.count({
      where: {
        tenantId,
        isBot: false,
        firstSeenAt: { gte: range.start, lt: range.end },
        status: { in: ["QUALIFICADO", "GANHO"] },
      },
    }),
    prisma.client.findMany({
      where: {
        tenantId,
        createdAt: { gte: range.start, lt: range.end },
        convertedFromLeadId: { not: null },
      },
      select: { id: true, isActive: true },
    }),
  ]);

  // Cada etapa daqui em diante é um SUBCONJUNTO da anterior (mesma coorte de
  // clientes vindos de Lead neste período) — nunca uma contagem independente,
  // senão "conversão" vira um número sem sentido (ex.: >100%) comparando
  // coortes diferentes. "Contratos assinados"/"Clientes ativos" no
  // resumo/canais medem outra coisa (todo mundo, não só quem veio de Lead);
  // aqui o funil é estritamente CRM → cliente.
  const clientIds = clientsFromLeads.map((c) => c.id);
  const contractsSigned = clientIds.length
    ? await prisma.contract.count({
        where: {
          tenantId,
          signedAt: { gte: range.start, lt: range.end },
          clientId: { in: clientIds },
        },
      })
    : 0;
  const activeClients = clientsFromLeads.filter((c) => c.isActive).length;

  const step = (
    label: string,
    count: number,
    previous: number | null,
  ): AcquisitionFunnelStep => ({
    label,
    count,
    conversionFromPrevious:
      previous && previous > 0 ? (count / previous) * 100 : null,
  });

  return [
    step("Leads identificados", leadsTotal, null),
    step("Leads qualificados", leadsQualified, leadsTotal),
    step("Clientes", clientIds.length, leadsQualified),
    step("Contratos assinados", contractsSigned, clientIds.length),
    // % de clientes (não de contratos): "ativo" não exige ter contrato.
    step("Clientes ativos", activeClients, clientIds.length),
  ];
}

/* ------------------------------ qualidade dos dados -------------------------- */

export async function getDataQuality(
  tenantId: string,
): Promise<DataQualityDTO> {
  const [
    leadsTotal,
    leadsSemOrigem,
    clientesTotal,
    clientesSemOrigem,
    contratosSemLead,
    receitasSemCliente,
  ] = await Promise.all([
    prisma.lead.count({ where: { tenantId, isBot: false } }),
    prisma.lead.count({ where: { tenantId, isBot: false, source: null } }),
    prisma.client.count({ where: { tenantId } }),
    prisma.client.count({
      where: { tenantId, convertedFromLeadId: null, acquisitionChannel: null },
    }),
    // "Sem lead relacionado" = o cliente do contrato não tem origem
    // rastreável (nem veio de um Lead, nem teve origem manual registrada).
    prisma.contract.count({
      where: {
        tenantId,
        client: { convertedFromLeadId: null, acquisitionChannel: null },
      },
    }),
    prisma.financialEntry.count({
      where: { tenantId, type: "receita", clientId: null },
    }),
  ]);

  // Process.clientId é obrigatório no schema (nunca fica sem cliente) — o
  // indicador existe para bater com o pedido da tarefa, mas é sempre 0 por
  // construção; não vale a pena gastar uma query para confirmar isso.
  const processosSemCliente = 0;

  const totalChecks = leadsTotal + clientesTotal;
  const totalIssues = leadsSemOrigem + clientesSemOrigem;
  const score =
    totalChecks > 0 ? 100 - (totalIssues / totalChecks) * 100 : null;

  return {
    score,
    leadsSemOrigem,
    clientesSemOrigem,
    contratosSemLead,
    receitasSemCliente,
    processosSemCliente,
  };
}
