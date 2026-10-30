/**
 * Visão Geral do Financeiro (F4A) — read model SOMENTE LEITURA (Prisma).
 * Regras, eixos e tipos: overview.ts.
 *
 * Nenhuma fórmula financeira nova: cada valor por lançamento vem de
 * office-revenue (a mesma fonte do resumo do Financeiro, do Dashboard e da
 * Rentabilidade):
 * - receita do escritório = `officeNetRevenuePaidAmount` (realizado) ou
 *   `officeNetRevenueAmount` (previsto/carteira): exclui a parte do cliente
 *   (parcela de acordo) e a participação PERCENTUAL dos parceiros;
 * - despesa operacional = `expensePaidAmount` com
 *   `nonPartnerPayoutExpenseWhere`: o repasse a parceiro percentual já saiu
 *   da receita e não é contado de novo como despesa; repasse de participação
 *   FIXA continua despesa normal;
 * - "a pagar" inclui todos os repasses em aberto (são, sim, obrigação), como
 *   no resumo do Financeiro.
 * Recorrência só entra como os FinancialEntry materializados (despesa normal).
 * Cancelado (`canceledAt`) nunca entra — inclusive o legado "pago e
 * cancelado", que a tela não gera (cancelar limpa a baixa).
 *
 * Consultas: 9 fixas por chamada (nenhuma por parceiro/categoria/mês), todas
 * filtradas pelo tenant. O realizado é lido de uma vez até o fim do período
 * (acumulado, período, período anterior, fluxo e parceiros saem das mesmas
 * linhas).
 */

import type { Prisma } from "@prisma/client";
import {
  addDaysToDateKey,
  dateOnlyKey,
  dateOnlyRange,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import type { DbClient } from "@/lib/db-transaction";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { overdueDueDateLimit, remainingAmount } from "./entry-status";
import { FinanceError } from "./finance-repository";
import { openingBalanceInAccumulated } from "./opening-balance";
import {
  expensePaidAmount,
  nonPartnerPayoutExpenseWhere,
  officeNetRevenueAmount,
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenuePaidAmount,
  officeRevenueRelation,
  officeRevenueWithLawyersRelation,
  paidFraction,
  partnerSharePaidAmount,
  partnerSharesByLawyer,
} from "./office-revenue";
import { openBalanceWhere, payablePortfolioWhere } from "./payment-where";
import {
  ENTRY_ORIGINS,
  PARTNER_OUTSTANDING_UNAVAILABLE,
  cashFlowMonths,
  categoryKey,
  categoryLabel,
  changeOf,
  entryOrigin,
  financeOverviewQuerySchema,
  fromCents,
  monthOf,
  monthsBetween,
  percentageOf,
  previousPeriod,
  toCents,
  type Cents,
  type EntryOrigin,
  type FinanceOverview,
  type PartnerOverviewItem,
} from "./overview";

/** Dia civil de uma coluna date-only (`paidAt`/`dueDate`). */
function dayOf(value: Date): string {
  return dateOnlyKey(value) ?? "";
}

const within = (day: string, range: { from: string; to: string }) =>
  day >= range.from && day <= range.to;

/** Soma em centavos por chave. */
class CentsByKey<K> {
  private readonly totals = new Map<K, Cents>();
  add(key: K, cents: Cents): void {
    this.totals.set(key, (this.totals.get(key) ?? 0) + cents);
  }
  get(key: K): Cents {
    return this.totals.get(key) ?? 0;
  }
  entries(): [K, Cents][] {
    return [...this.totals.entries()];
  }
}

export async function getFinanceOverview(
  db: DbClient,
  input: { tenantId: string; from: string; to: string },
  options: { now?: Date } = {},
): Promise<FinanceOverview> {
  const parsed = financeOverviewQuerySchema.safeParse({
    from: input.from,
    to: input.to,
  });
  if (!parsed.success) {
    throw new FinanceError(
      parsed.error.issues[0]?.message ?? "Período inválido",
    );
  }
  const { from, to } = parsed.data;
  const { tenantId } = input;
  const now = options.now ?? new Date();
  const today = saoPauloDateKey(now);
  const overdueLimit = overdueDueDateLimit(now).getTime();

  const period = { from, to };
  const previous = previousPeriod(from, to);
  const flowMonths = cashFlowMonths(from, to);
  const periodMonths = monthsBetween(monthOf(from), monthOf(to));
  // Fim do período (exclusivo) por DIA CIVIL — cobre 00:00Z/03:00Z/15:00Z.
  const untilEnd = { lt: startOfDateOnlyDay(addDaysToDateKey(to, 1)) };
  const periodRange = dateOnlyRange(from, to);
  const base = {
    tenantId,
    canceledAt: null,
  } satisfies Prisma.FinancialEntryWhereInput;

  const [
    paidRevenue,
    paidExpenses,
    paidPayouts,
    openRevenue,
    openExpenses,
    dueRevenue,
    dueExpenses,
    participations,
    openingRow,
  ] = await Promise.all([
    // Realizado (receita) até o fim do período: acumulado, período, anterior,
    // fluxo e participação apurada dos parceiros.
    db.financialEntry.findMany({
      where: { ...base, type: "receita", paidAt: untilEnd },
      select: {
        paidAt: true,
        amount: true,
        paidAmount: true,
        ...officeRevenueWithLawyersRelation,
      },
    }),
    // Realizado (despesa operacional) até o fim do período.
    db.financialEntry.findMany({
      where: {
        ...base,
        type: "despesa",
        paidAt: untilEnd,
        ...nonPartnerPayoutExpenseWhere,
      },
      select: {
        paidAt: true,
        amount: true,
        paidAmount: true,
        category: true,
        recurrenceId: true,
        partnerLawyerId: true,
        agreementInstallment: { select: { id: true } },
      },
    }),
    // Repasses a parceiros PAGOS no período (percentual ou fixo).
    db.financialEntry.findMany({
      where: {
        ...base,
        type: "despesa",
        partnerLawyerId: { not: null },
        paidOutside: false,
        paidAt: periodRange,
      },
      select: {
        amount: true,
        paidAmount: true,
        partnerLawyer: { select: { lawyerId: true } },
      },
    }),
    // Carteira aberta (hoje) — pagamento parcial entra pelo saldo restante.
    db.financialEntry.findMany({
      where: { ...base, type: "receita", ...openBalanceWhere() },
      select: {
        amount: true,
        dueDate: true,
        paidAt: true,
        paidAmount: true,
        ...officeRevenueRelation,
      },
    }),
    db.financialEntry.findMany({
      where: { ...base, type: "despesa", ...payablePortfolioWhere(now) },
      select: {
        amount: true,
        dueDate: true,
        paidAt: true,
        paidAmount: true,
        canceledAt: true,
        partnerLawyer: { select: { lawyerId: true } },
      },
    }),
    // Previsto: vencimento no período, pago ou não.
    db.financialEntry.findMany({
      where: { ...base, type: "receita", dueDate: periodRange },
      select: { amount: true, dueDate: true, ...officeRevenueRelation },
    }),
    db.financialEntry.findMany({
      where: {
        ...base,
        type: "despesa",
        dueDate: periodRange,
        ...nonPartnerPayoutExpenseWhere,
      },
      select: { amount: true, dueDate: true },
    }),
    db.processPartnerLawyer.findMany({
      where: { process: { tenantId } },
      select: {
        lawyerId: true,
        participationType: true,
        fixedAmount: true,
        lawyer: { select: { name: true } },
      },
    }),
    db.tenantOpeningBalance.findUnique({
      where: { tenantId },
      select: { amount: true, asOf: true },
    }),
  ]);

  /* ------------------------------- realizado ------------------------------- */
  const realizedRevenue = { period: 0, previous: 0, accumulated: 0 };
  // Composição do realizado no período: bruto do escritório e parceiros.
  let realizedGross = 0;
  let realizedPartners = 0;
  const realizedExpenses = { period: 0, previous: 0, accumulated: 0 };
  const flowRevenue = new CentsByKey<string>();
  const flowExpenses = new CentsByKey<string>();
  const shareByLawyer = new CentsByKey<number>();
  // Realizado mês a mês só com os dias DO PERÍODO (período personalizado).
  const realizedRevenueInPeriod = new CentsByKey<string>();
  const realizedExpensesInPeriod = new CentsByKey<string>();

  for (const row of paidRevenue) {
    const day = dayOf(row.paidAt!);
    const cents = toCents(officeNetRevenuePaidAmount(row));
    realizedRevenue.accumulated += cents;
    flowRevenue.add(monthOf(day), cents);
    if (previous && within(day, previous)) realizedRevenue.previous += cents;
    if (!within(day, period)) continue;
    realizedRevenue.period += cents;
    realizedRevenueInPeriod.add(monthOf(day), cents);
    realizedGross += toCents(officeRevenuePaidAmount(row));
    realizedPartners += toCents(partnerSharePaidAmount(row));
    for (const share of partnerSharesByLawyer(row, paidFraction(row))) {
      shareByLawyer.add(share.lawyerId, toCents(share.amount));
    }
  }

  const byCategory = new CentsByKey<string | null>();
  const byOrigin = new CentsByKey<EntryOrigin>();
  for (const row of paidExpenses) {
    const day = dayOf(row.paidAt!);
    const cents = toCents(expensePaidAmount(row));
    realizedExpenses.accumulated += cents;
    flowExpenses.add(monthOf(day), cents);
    if (previous && within(day, previous)) realizedExpenses.previous += cents;
    if (!within(day, period)) continue;
    realizedExpenses.period += cents;
    realizedExpensesInPeriod.add(monthOf(day), cents);
    byCategory.add(categoryKey(row.category), cents);
    byOrigin.add(entryOrigin(row), cents);
  }

  /* -------------------------------- previsto ------------------------------- */
  const forecastRevenueByMonth = new CentsByKey<string>();
  for (const row of dueRevenue) {
    forecastRevenueByMonth.add(
      monthOf(dayOf(row.dueDate)),
      toCents(officeNetRevenueAmount(row)),
    );
  }
  // Previsto é o valor DEVIDO (como na receita): uma despesa paga em parte
  // continua prevista pelo total — o pago vai para o realizado e o saldo
  // para o "a pagar". Usar o valor pago aqui encolhia o previsto.
  const forecastExpensesByMonth = new CentsByKey<string>();
  for (const row of dueExpenses) {
    forecastExpensesByMonth.add(
      monthOf(dayOf(row.dueDate)),
      toCents(decimalToNumber(row.amount)),
    );
  }
  const forecastRevenue = periodMonths.reduce(
    (sum, month) => sum + forecastRevenueByMonth.get(month),
    0,
  );
  const forecastExpenses = periodMonths.reduce(
    (sum, month) => sum + forecastExpensesByMonth.get(month),
    0,
  );

  /* -------------------------------- carteira ------------------------------- */
  let receivable = 0;
  let overdueReceivable = 0;
  for (const row of openRevenue) {
    const cents = toCents(officeNetRevenueOpenAmount(row));
    receivable += cents;
    if (row.dueDate.getTime() < overdueLimit) overdueReceivable += cents;
  }
  let payable = 0;
  let overduePayable = 0;
  const openPayoutsByLawyer = new CentsByKey<number>();
  for (const row of openExpenses) {
    const cents = toCents(remainingAmount(row));
    payable += cents;
    if (row.dueDate.getTime() < overdueLimit) overduePayable += cents;
    if (row.partnerLawyer)
      openPayoutsByLawyer.add(row.partnerLawyer.lawyerId, cents);
  }

  /* -------------------------------- parceiros ------------------------------ */
  const payoutsByLawyer = new CentsByKey<number>();
  for (const row of paidPayouts) {
    if (!row.partnerLawyer) continue;
    payoutsByLawyer.add(
      row.partnerLawyer.lawyerId,
      toCents(expensePaidAmount(row)),
    );
  }
  const lawyers = new Map<
    number,
    { name: string; hasFixed: boolean; fixedCents: Cents }
  >();
  for (const participation of participations) {
    const current = lawyers.get(participation.lawyerId) ?? {
      name: participation.lawyer.name,
      hasFixed: false,
      fixedCents: 0,
    };
    if (participation.participationType === "fixo") {
      current.hasFixed = true;
      current.fixedCents += toCents(
        decimalToNumberOrNull(participation.fixedAmount) ?? 0,
      );
    }
    lawyers.set(participation.lawyerId, current);
  }
  for (const [lawyerId] of [
    ...shareByLawyer.entries(),
    ...payoutsByLawyer.entries(),
    ...openPayoutsByLawyer.entries(),
  ]) {
    if (!lawyers.has(lawyerId)) {
      lawyers.set(lawyerId, {
        name: `Advogado #${lawyerId}`,
        hasFixed: false,
        fixedCents: 0,
      });
    }
  }
  const partnerItems: PartnerOverviewItem[] = [...lawyers.entries()]
    .map(([lawyerId, lawyer]) => ({
      lawyerId,
      name: lawyer.name,
      shareOnRealizedRevenue: fromCents(shareByLawyer.get(lawyerId)),
      payoutsPaid: fromCents(payoutsByLawyer.get(lawyerId)),
      payoutsOpen: fromCents(openPayoutsByLawyer.get(lawyerId)),
      hasFixedParticipation: lawyer.hasFixed,
      fixedAgreedTotal: fromCents(lawyer.fixedCents),
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "pt-BR") || a.lawyerId - b.lawyerId,
    );

  /* --------------------------------- saída --------------------------------- */
  const totals = (revenue: Cents, expenses: Cents) => ({
    revenue: fromCents(revenue),
    expenses: fromCents(expenses),
    result: fromCents(revenue - expenses),
  });
  const opening = openingRow
    ? {
        amount: decimalToNumber(openingRow.amount),
        asOf: dateOnlyKey(openingRow.asOf) ?? "",
      }
    : null;
  const openingApplies = opening != null && opening.asOf <= to;
  const openingCents = toCents(openingBalanceInAccumulated(to, opening));

  return {
    period: { from, to, today },
    realized: {
      basis: "paidAt",
      ...totals(realizedRevenue.period, realizedExpenses.period),
      grossRevenue: fromCents(realizedGross),
      partnerShare: fromCents(realizedPartners),
    },
    previousPeriod: previous
      ? {
          ...previous,
          ...totals(realizedRevenue.previous, realizedExpenses.previous),
          changes: {
            revenue: changeOf(realizedRevenue.period, realizedRevenue.previous),
            expenses: changeOf(
              realizedExpenses.period,
              realizedExpenses.previous,
            ),
            result: changeOf(
              realizedRevenue.period - realizedExpenses.period,
              realizedRevenue.previous - realizedExpenses.previous,
            ),
          },
        }
      : null,
    forecast: {
      basis: "dueDate",
      revenue: fromCents(forecastRevenue),
      expenses: fromCents(forecastExpenses),
    },
    forecastVsRealized: {
      revenue: {
        forecast: fromCents(forecastRevenue),
        realized: fromCents(realizedRevenue.period),
      },
      expenses: {
        forecast: fromCents(forecastExpenses),
        realized: fromCents(realizedExpenses.period),
      },
      months: periodMonths.map((month) => ({
        month,
        revenue: {
          forecast: fromCents(forecastRevenueByMonth.get(month)),
          realized: fromCents(realizedRevenueInPeriod.get(month)),
        },
        expenses: {
          forecast: fromCents(forecastExpensesByMonth.get(month)),
          realized: fromCents(realizedExpensesInPeriod.get(month)),
        },
      })),
    },
    portfolio: {
      asOf: today,
      receivable: fromCents(receivable),
      overdueReceivable: fromCents(overdueReceivable),
      payable: fromCents(payable),
      overduePayable: fromCents(overduePayable),
    },
    accumulated: {
      asOf: to,
      revenue: fromCents(realizedRevenue.accumulated),
      expenses: fromCents(realizedExpenses.accumulated),
      openingBalance: openingApplies ? opening.amount : null,
      registeredResult: fromCents(
        realizedRevenue.accumulated -
          realizedExpenses.accumulated +
          openingCents,
      ),
    },
    cashFlow: flowMonths.map((month) => ({
      month,
      ...totals(flowRevenue.get(month), flowExpenses.get(month)),
    })),
    expensesByCategory: byCategory
      .entries()
      .map(([category, cents]) => ({
        category,
        label: categoryLabel(category),
        amount: fromCents(cents),
        percentage: percentageOf(cents, realizedExpenses.period),
      }))
      .sort(
        (a, b) =>
          b.amount - a.amount || a.label.localeCompare(b.label, "pt-BR"),
      ),
    expensesByOrigin: ENTRY_ORIGINS.map((origin) => ({
      origin,
      amount: fromCents(byOrigin.get(origin)),
    })),
    partners: {
      items: partnerItems,
      outstanding: {
        available: false,
        reasons: PARTNER_OUTSTANDING_UNAVAILABLE,
      },
    },
  };
}
