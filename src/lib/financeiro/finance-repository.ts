/**
 * Repositório do módulo Financeiro — PostgreSQL (Prisma).
 * CRUD de lançamentos (avulsos ou parcelados via título), baixa, listagem
 * paginada + resumo de caixa. Status derivado em `computeEntryStatus`.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { parseBrazilDate } from "@/lib/acordos/status";
import { decimalToNumber, decimalToNumberOrNull, sumMoney } from "@/lib/money";
import { dateOnlyRange } from "@/lib/datas";
import type { FinancialEntry, Prisma, PrismaClient } from "@prisma/client";
import {
  computeEntryStatus,
  overdueDueDateLimit,
  remainingAmount,
} from "./entry-status";
import { generateInstallments } from "./installments";
import {
  expensePaidAmount,
  nonPartnerPayoutExpenseWhere,
  officeNetRevenueOpenAmount,
  officeNetRevenuePaidAmount,
  officeRevenueAmount,
  officeRevenuePaidAmount,
  officeRevenueRelation,
  partnerShareAmount,
  partnerSharePaidAmount,
  PERCENTAGE_PARTICIPATION_TYPES,
} from "./office-revenue";
import {
  fullyPaidWhere,
  futureRecurrenceWhere,
  openBalanceWhere,
  partiallyPaidWhere,
  payablePortfolioWhere,
  withinRecurrenceHorizonWhere,
} from "./payment-where";
import {
  cursorWhere,
  decodeCursor,
  encodeCursor,
  entryOrderBy,
} from "./pagination";
import { assertConfirmed, type ConfirmationWarning } from "./confirmations";
import { dateRangeWarnings } from "./date-guards";
import { matchPartnerNames, partnerNameWarning } from "./partner-match";
import { dateOnlyKey } from "@/lib/datas";
import { duplicatePlanWarnings } from "./duplicate-repository";
import {
  cancelAuditSnapshot,
  reopenPatch,
  softCancelPatch,
} from "./soft-cancel";
import { closeProcessIfAgreementsSettled } from "@/lib/acordos/process-closure";
import {
  assertInstallmentPayoutsWithinDue,
  assertPayoutEditWithinDue,
} from "@/lib/acordos/partner-payout";
import {
  CLIENT_CASE_RECEIPT_SOURCE,
  syncClientCaseReceipt,
} from "./client-case-receipt";
import type {
  EntryDetailResult,
  EntryDTO,
  EntryListFilters,
  EntryListResult,
  FinancePeriodSummary,
  FinanceSummary,
  InstallmentGroupSummary,
} from "./types";
import type { EntryCreateInput, EntryUpdateInput } from "./validation";
import { RECURRENCE_MESSAGES } from "./recurrence/rules";
import {
  competenceMonthValue,
  competencePeriodWhere,
  formatCompetenceMonth,
} from "./competence";

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
  agreementInstallment: {
    select: {
      id: true,
      agreementId: true,
      installmentNumber: true,
      feeAmount: true,
      succumbencyFeeAmount: true,
    },
  },
} satisfies Prisma.FinancialEntryInclude;

type EntryInstallment = {
  id: number;
  agreementId: number;
  installmentNumber: number;
  feeAmount: Prisma.Decimal | number;
  succumbencyFeeAmount: Prisma.Decimal | number;
};

type EntryWithRels = FinancialEntry & {
  client?: { name: string } | null;
  process?: { processNumber: string | null } | null;
  agreementInstallment?: EntryInstallment | null;
};

/** BUG-013: permite injetar um `Prisma.TransactionClient` — usado pelo
 * orquestrador de atendimento (wizard.ts) para compor a criação do
 * lançamento na MESMA transação do cliente/processo/atendimento. */
type FinanceDb = PrismaClient | Prisma.TransactionClient;

const roundCents = (value: number) => Math.round(value * 100) / 100;

function toEntryDTO(e: EntryWithRels, now = new Date()): EntryDTO {
  const {
    dueDate,
    paidAt,
    canceledAt,
    createdAt,
    updatedAt,
    client,
    process,
    agreementInstallment,
    amount,
    paidAmount,
    canceledPaidAt,
    canceledPaidAmount,
    competenceMonth,
    ...rest
  } = e;
  const feeAmount = agreementInstallment
    ? decimalToNumber(agreementInstallment.feeAmount)
    : null;
  const succumbencyFeeAmount = agreementInstallment
    ? decimalToNumber(agreementInstallment.succumbencyFeeAmount)
    : null;
  return {
    ...rest,
    competenceMonth: formatCompetenceMonth(competenceMonth),
    amount: decimalToNumber(amount),
    paidAmount: decimalToNumberOrNull(paidAmount),
    dueDate: dueDate.toISOString(),
    paidAt: paidAt ? paidAt.toISOString() : null,
    canceledAt: canceledAt ? canceledAt.toISOString() : null,
    canceledPaidAt: canceledPaidAt ? canceledPaidAt.toISOString() : null,
    canceledPaidAmount: decimalToNumberOrNull(canceledPaidAmount),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status: computeEntryStatus(dueDate, paidAt, now, canceledAt, {
      amount,
      paidAmount,
    }),
    remainingAmount: remainingAmount({
      amount,
      paidAt,
      paidAmount,
      canceledAt,
    }),
    clientName: client?.name ?? null,
    processNumber: process?.processNumber ?? null,
    agreementId: agreementInstallment?.agreementId ?? null,
    agreementInstallmentId: agreementInstallment?.id ?? null,
    feeAmount,
    succumbencyFeeAmount,
    clientAmount:
      feeAmount == null
        ? null
        : roundCents(Math.max(0, decimalToNumber(amount) - feeAmount)),
  };
}

/** Traduz o status derivado em condições de query (paidAt/dueDate). O limite
 * de vencido é o de `computeEntryStatus` (dia civil de hoje em SP), para o
 * filtro nunca discordar do selo da linha. */
function statusWhere(status?: string): Prisma.FinancialEntryWhereInput {
  if (status === "cancelado") return { canceledAt: { not: null } };
  // Carteira aberta inclui o saldo dos pagamentos parciais.
  if (status === "aberto")
    return { AND: [{ canceledAt: null }, openBalanceWhere()] };
  if (status === "pago")
    return { AND: [{ canceledAt: null }, fullyPaidWhere()] };
  if (status === "parcial")
    return { AND: [{ canceledAt: null }, partiallyPaidWhere()] };
  if (status === "pendente")
    return {
      canceledAt: null,
      paidAt: null,
      dueDate: { gte: overdueDueDateLimit() },
    };
  if (status === "vencido")
    return {
      canceledAt: null,
      paidAt: null,
      dueDate: { lt: overdueDueDateLimit() },
    };
  return {};
}

const expenseAmountsSelect = {
  amount: true,
  paidAt: true,
  paidAmount: true,
} satisfies Prisma.FinancialEntrySelect;

const isPercentagePayout = (entry: {
  partnerLawyer: { participationType: string } | null;
}) =>
  (PERCENTAGE_PARTICIPATION_TYPES as readonly string[]).includes(
    entry.partnerLawyer?.participationType ?? "",
  );

export async function computeSummary(
  tenantId: string,
  clientId?: number,
  from?: string,
  to?: string,
  now: Date = new Date(),
): Promise<FinanceSummary> {
  const base: Prisma.FinancialEntryWhereInput = {
    tenantId,
    ...(clientId ? { clientId } : {}),
    canceledAt: null,
  };
  const [
    receitasPagas,
    receitasAbertas,
    despesasPagas,
    despesasAbertas,
    periodo,
  ] = await Promise.all([
    prisma.financialEntry.findMany({
      where: { ...base, type: "receita", paidAt: { not: null } },
      select: { amount: true, paidAmount: true, ...officeRevenueRelation },
    }),
    // Receita própria do escritório: para parcela de acordo com repasse ao
    // cliente, `amount` é o valor bruto — não pode ser somado como receita
    // (ver officeRevenueAmount). Por isso não usa aggregate. Parcial entra
    // com o saldo restante.
    prisma.financialEntry.findMany({
      where: { ...base, type: "receita", ...openBalanceWhere() },
      select: {
        amount: true,
        paidAt: true,
        paidAmount: true,
        ...officeRevenueRelation,
      },
    }),
    prisma.financialEntry.findMany({
      where: {
        ...base,
        type: "despesa",
        paidAt: { not: null },
        // Repasse a parceiro percentual já foi deduzido da receita — contar
        // também como despesa seria a mesma saída duas vezes.
        ...nonPartnerPayoutExpenseWhere,
      },
      select: { amount: true, paidAmount: true },
    }),
    prisma.financialEntry.findMany({
      where: { ...base, type: "despesa", ...payablePortfolioWhere(now) },
      select: {
        ...expenseAmountsSelect,
        partnerLawyer: { select: { participationType: true } },
      },
    }),
    computePeriodSummary(base, from, to, now),
  ]);
  // Somas em centavos, arredondando por lançamento (sumMoney) — a mesma
  // regra da Visão Geral, para os números das duas seções baterem.
  const recebido = sumMoney(receitasPagas, officeNetRevenuePaidAmount);
  const aReceber = sumMoney(receitasAbertas, officeNetRevenueOpenAmount);
  const aPagar = sumMoney(despesasAbertas, remainingAmount);
  const aPagarRepasses = sumMoney(
    despesasAbertas.filter(isPercentagePayout),
    remainingAmount,
  );
  const pago = sumMoney(despesasPagas, expensePaidAmount);
  return {
    aReceber,
    recebido,
    aPagar,
    aPagarRepasses,
    pago,
    saldo: roundCents(recebido - pago),
    periodo,
  };
}

/**
 * Recorte do período selecionado na tela pela COMPETÊNCIA do lançamento
 * (`competenceMonth`; sem ela, o mês do VENCIMENTO), nunca pela data de
 * pagamento.
 *
 * É isso que faz uma parcela de acordo com vencimento em 10/10/2026 aparecer
 * em Outubro/2026 como valor previsto, e o pró-labore de setembro pago em
 * 05/10 contar em setembro.
 *
 * Sem período (carteira inteira): recorrência só até o fim do horizonte
 * único — o "futuro" já lançado vai para `despesasFuturas`, o mesmo corte do
 * `aPagar`.
 *
 * Invariantes: `previsto = recebido + aReceber + atrasado` e
 * `despesas = despesasPagas + despesasAPagar` (parcial: a parte paga em
 * `despesasPagas`, o saldo em `despesasAPagar`).
 */
async function computePeriodSummary(
  base: Prisma.FinancialEntryWhereInput,
  from?: string,
  to?: string,
  now: Date = new Date(),
): Promise<FinancePeriodSummary> {
  const period = competencePeriodWhere(from, to);
  const overdueLimit = overdueDueDateLimit(now);

  const [receitas, despesas, futuras] = await Promise.all([
    prisma.financialEntry.findMany({
      where: { ...base, type: "receita", ...(period ? { AND: [period] } : {}) },
      select: {
        amount: true,
        paidAmount: true,
        paidAt: true,
        dueDate: true,
        ...officeRevenueRelation,
      },
    }),
    prisma.financialEntry.findMany({
      where: {
        ...base,
        type: "despesa",
        AND: [
          nonPartnerPayoutExpenseWhere,
          period ?? withinRecurrenceHorizonWhere(now),
        ],
      },
      select: expenseAmountsSelect,
    }),
    period
      ? Promise.resolve([])
      : prisma.financialEntry.findMany({
          where: {
            ...base,
            type: "despesa",
            AND: [nonPartnerPayoutExpenseWhere, futureRecurrenceWhere(now)],
          },
          select: expenseAmountsSelect,
        }),
  ]);

  const result: FinancePeriodSummary = {
    bruto: 0,
    parceiros: 0,
    previsto: 0,
    recebido: 0,
    brutoRecebido: 0,
    parceirosRecebido: 0,
    aReceber: 0,
    atrasado: 0,
    despesas: 0,
    despesasPagas: 0,
    despesasAPagar: 0,
    despesasFuturas: 0,
    saldo: 0,
    from: from ?? null,
    to: to ?? null,
  };

  // Acumula em CENTAVOS, arredondando cada lançamento (como sumMoney).
  const cents = (value: number) => Math.round(value * 100);
  const acc = {
    bruto: 0,
    parceiros: 0,
    previsto: 0,
    recebido: 0,
    brutoRecebido: 0,
    parceirosRecebido: 0,
    aReceber: 0,
    atrasado: 0,
    despesas: 0,
    despesasPagas: 0,
    despesasAPagar: 0,
    despesasFuturas: 0,
  };
  for (const entry of receitas) {
    const bruto = officeRevenueAmount(entry);
    const parceiros = partnerShareAmount(entry);
    acc.bruto += cents(bruto);
    acc.parceiros += cents(parceiros);
    acc.previsto += cents(Math.max(0, bruto - parceiros));
    // Recebido pelas MESMAS funções da Visão Geral (office-revenue): parcial
    // na proporção paga; receita comum paga a maior (juros, multa) conta o
    // valor efetivamente recebido. O saldo segue a receber/atrasado.
    if (entry.paidAt) {
      acc.recebido += cents(officeNetRevenuePaidAmount(entry));
      acc.brutoRecebido += cents(officeRevenuePaidAmount(entry));
      acc.parceirosRecebido += cents(partnerSharePaidAmount(entry));
    }
    const open = cents(officeNetRevenueOpenAmount(entry));
    if (open <= 0) continue;
    if (entry.dueDate.getTime() < overdueLimit.getTime()) acc.atrasado += open;
    else acc.aReceber += open;
  }

  for (const entry of despesas) {
    const paid = entry.paidAt ? cents(expensePaidAmount(entry)) : 0;
    const open = cents(remainingAmount(entry));
    acc.despesasPagas += paid;
    acc.despesasAPagar += open;
    acc.despesas += paid + open;
  }
  for (const entry of futuras)
    acc.despesasFuturas += cents(remainingAmount(entry));

  for (const key of Object.keys(acc) as (keyof typeof acc)[])
    result[key] = acc[key] / 100;
  result.saldo = (acc.recebido - acc.despesasPagas) / 100;
  return result;
}

export async function listEntries(
  filters: EntryListFilters,
  tenantId: string,
): Promise<EntryListResult> {
  const [entryPage, summary] = await Promise.all([
    listEntryPage(filters, tenantId),
    computeSummary(tenantId, filters.clientId, filters.from, filters.to),
  ]);

  const groupIds = [
    ...new Set(
      entryPage.entries
        .map((r) => r.installmentGroupId)
        .filter((id): id is string => id != null),
    ),
  ];
  const groupSummaries = await installmentGroupSummaries(groupIds, tenantId);

  return { ...entryPage, summary, groupSummaries };
}

/** Só a página de lançamentos (sem resumo nem agrupamento por título): mesma
 * ordenação estável, filtros e cursor de `listEntries`. */
export async function listEntryPage(
  filters: EntryListFilters,
  tenantId: string,
): Promise<Omit<EntryListResult, "summary" | "groupSummaries">> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, filters.pageSize ?? PAGE_SIZE),
  );
  const sort = filters.sort ?? "dueDate";
  const order = filters.order ?? "asc";

  // Condições compostas por AND: status, busca e cursor usam OR próprios e
  // não podem sobrescrever um ao outro.
  const and: Prisma.FinancialEntryWhereInput[] = [
    { tenantId },
    statusWhere(filters.status),
  ];
  if (filters.includeCanceled === false && filters.status !== "cancelado")
    and.push({ canceledAt: null });
  if (filters.type) and.push({ type: filters.type });
  if (filters.clientId) and.push({ clientId: filters.clientId });
  if (filters.from || filters.to) {
    // Vencimento e data de pagamento são date-only: faixa por dia civil.
    const period = dateOnlyRange(filters.from, filters.to);
    and.push(
      filters.status === "pago" || filters.status === "parcial"
        ? { paidAt: period }
        : { dueDate: period },
    );
  }
  if (filters.q) {
    and.push({
      OR: [
        { description: { contains: filters.q, mode: "insensitive" } },
        { client: { name: { contains: filters.q, mode: "insensitive" } } },
      ],
    });
  }
  const where: Prisma.FinancialEntryWhereInput = { AND: and };
  const cursor = filters.cursor
    ? decodeCursor(filters.cursor, sort, order)
    : null;
  const pageWhere: Prisma.FinancialEntryWhereInput = cursor
    ? { AND: [...and, cursorWhere(cursor)] }
    : where;

  const now = new Date();
  const [total, rows] = await Promise.all([
    prisma.financialEntry.count({ where }),
    prisma.financialEntry.findMany({
      where: pageWhere,
      orderBy: entryOrderBy(sort, order),
      ...(cursor ? {} : { skip: (page - 1) * pageSize }),
      // Um a mais só para saber se existe próxima página.
      take: pageSize + 1,
      include: relInclude,
    }),
  ]);
  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const last = pageRows[pageRows.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last, sort, order) : null;

  return {
    total,
    page: cursor ? 1 : page,
    pageSize,
    nextCursor,
    entries: pageRows.map((r) => toEntryDTO(r, now)),
  };
}

/** Resumo agregado (todas as parcelas, não só as da página atual) de cada
 * título parcelado presente na listagem — usado para o agrupamento visual
 * da tabela (Épico 04): "12 parcelas · 5 pagas · 7 pendentes". */
async function installmentGroupSummaries(
  groupIds: string[],
  tenantId: string,
): Promise<Record<string, InstallmentGroupSummary>> {
  if (groupIds.length === 0) return {};

  const [totals, paid, canceled, pendingMin] = await Promise.all([
    prisma.financialEntry.groupBy({
      by: ["installmentGroupId"],
      where: { installmentGroupId: { in: groupIds }, tenantId },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.financialEntry.groupBy({
      by: ["installmentGroupId"],
      // Parcial não é "paga": continua contando como pendente.
      where: {
        installmentGroupId: { in: groupIds },
        tenantId,
        ...fullyPaidWhere(),
      },
      _count: { _all: true },
    }),
    prisma.financialEntry.groupBy({
      by: ["installmentGroupId"],
      where: {
        installmentGroupId: { in: groupIds },
        tenantId,
        canceledAt: { not: null },
      },
      _count: { _all: true },
    }),
    prisma.financialEntry.groupBy({
      by: ["installmentGroupId"],
      where: {
        installmentGroupId: { in: groupIds },
        tenantId,
        paidAt: null,
        canceledAt: null,
      },
      _min: { dueDate: true },
    }),
  ]);

  const paidMap = new Map(
    paid.map((p) => [p.installmentGroupId as string, p._count._all]),
  );
  const canceledMap = new Map(
    canceled.map((c) => [c.installmentGroupId as string, c._count._all]),
  );
  const nextDueMap = new Map(
    pendingMin.map((p) => [p.installmentGroupId as string, p._min.dueDate]),
  );

  const result: Record<string, InstallmentGroupSummary> = {};
  for (const t of totals) {
    const gid = t.installmentGroupId as string;
    const totalCount = t._count._all;
    const paidCount = paidMap.get(gid) ?? 0;
    const canceledCount = canceledMap.get(gid) ?? 0;
    const nextDueDate = nextDueMap.get(gid) ?? null;
    result[gid] = {
      totalCount,
      paidCount,
      canceledCount,
      pendingCount: Math.max(0, totalCount - paidCount - canceledCount),
      totalAmount: decimalToNumber(t._sum.amount),
      nextDueDate: nextDueDate ? nextDueDate.toISOString() : null,
    };
  }
  return result;
}

export async function getEntry(
  id: number,
  tenantId: string,
): Promise<EntryDetailResult | null> {
  const e = await prisma.financialEntry.findFirst({
    where: { id, tenantId },
    include: relInclude,
  });
  if (!e) return null;

  const now = new Date();
  const entry = toEntryDTO(e, now);

  // Ocorrência de despesa recorrente: referência só leitura à regra (mesmo
  // tenant) para o detalhe mostrar a origem e o link "Ver recorrência".
  const recurrence = e.recurrenceId
    ? await prisma.financialRecurrence.findFirst({
        where: { id: e.recurrenceId, tenantId },
        select: { id: true, description: true, status: true },
      })
    : null;

  if (!e.installmentGroupId) return { entry, title: [entry], recurrence };

  const siblings = await prisma.financialEntry.findMany({
    where: { installmentGroupId: e.installmentGroupId, tenantId },
    orderBy: { installmentNumber: "asc" },
    include: relInclude,
  });
  return {
    entry,
    title: siblings.map((s) => toEntryDTO(s, now)),
    recurrence,
  };
}

/**
 * Cria um lançamento avulso ou, se `installmentCount` > 1, um título
 * parcelado. `db` opcional (BUG-013) permite compor esta criação dentro de
 * uma transação maior (ex.: o orquestrador de atendimento) — nesse caso,
 * como o Prisma não suporta transação aninhada, as parcelas são criadas em
 * sequência no MESMO `db` recebido (já herdam a atomicidade da transação
 * externa) em vez de abrir um `$transaction` próprio.
 */
export interface CreateEntriesOptions {
  /** Pula os avisos que pedem confirmação (data fora da faixa, parceiro,
   * duplicidade). Só para fluxos internos sem tela de confirmação. */
  skipWarnings?: boolean;
  now?: Date;
}

export async function createEntries(
  input: EntryCreateInput,
  tenantId: string | null,
  userId?: number,
  db: FinanceDb = prisma,
  options: CreateEntriesOptions = {},
): Promise<EntryDTO[]> {
  if (input.clientId) {
    const client = await db.client.findFirst({
      where: tenantId
        ? { id: input.clientId, tenantId }
        : { id: input.clientId },
      select: { id: true },
    });
    if (!client) throw new FinanceError("Cliente não encontrado", 404);
  }
  let processNumber: string | null = null;
  if (input.processId) {
    if (!input.clientId)
      throw new FinanceError("Informe o cliente para vincular o processo");
    const process = await db.process.findFirst({
      where: tenantId
        ? { id: input.processId, clientId: input.clientId, tenantId }
        : { id: input.processId, clientId: input.clientId },
      select: { id: true, processNumber: true },
    });
    if (!process)
      throw new FinanceError(
        "O processo selecionado não pertence ao cliente informado",
      );
    processNumber = process.processNumber;
  }
  const count =
    input.installmentCount && input.installmentCount > 1
      ? input.installmentCount
      : 1;
  const parts =
    count > 1
      ? generateInstallments({
          total: input.amount,
          count,
          firstDueDate: parseBrazilDate(input.dueDate),
        })
      : [];

  if (!options.skipWarnings) {
    const dueKeys =
      count > 1
        ? parts.map((p) => dateOnlyKey(p.dueDate) ?? "")
        : [input.dueDate.slice(0, 10)];
    const warnings: ConfirmationWarning[] = [
      ...dateRangeWarnings(
        { dueDate: dueKeys[0], paidAt: input.paidAt, processNumber },
        options.now,
      ),
      ...(dueKeys.length > 1
        ? dateRangeWarnings(
            { dueDate: dueKeys[dueKeys.length - 1] },
            options.now,
          )
        : []),
    ];
    if (input.type === "despesa" && tenantId) {
      const partners = await db.lawyer.findMany({
        where: { tenantId, active: true },
        select: { id: true, name: true },
      });
      const warning = partnerNameWarning(
        matchPartnerNames([input.description, input.notes], partners),
      );
      if (warning) warnings.push(warning);
    }
    if (count > 1 && input.clientId) {
      warnings.push(
        ...(await duplicatePlanWarnings(db, {
          tenantId,
          clientId: input.clientId,
          type: input.type,
          candidate: parts.map((p) => ({
            amount: p.amount,
            dueDate: dateOnlyKey(p.dueDate) ?? "",
          })),
        })),
      );
    }
    assertConfirmed(warnings, input.confirm);
  }

  // Baixa na criação (só avulso — o schema garante): pago ou parcial.
  const payment =
    count === 1 && input.paidAt && input.status !== "pendente"
      ? {
          paidAt: parseBrazilDate(input.paidAt),
          paidAmount: input.paidAmount ?? input.amount,
        }
      : {};

  const base = {
    type: input.type,
    description: input.description,
    category: input.category ?? null,
    paymentMethod: input.paymentMethod ?? null,
    notes: input.notes ?? null,
    clientId: input.clientId ?? null,
    processId: input.processId ?? null,
    competenceMonth: input.competenceMonth
      ? competenceMonthValue(input.competenceMonth)
      : null,
    tenantId,
    createdById: userId ?? null,
  };

  if (count === 1) {
    const e = await db.financialEntry.create({
      data: {
        ...base,
        ...payment,
        amount: input.amount,
        dueDate: parseBrazilDate(input.dueDate),
        installmentNumber: 1,
        installmentTotal: 1,
      },
      include: relInclude,
    });
    if (userId && "paidAt" in payment) {
      await recordAudit(
        {
          actorId: userId,
          tenantId,
          action: "PAY",
          entityType: "FinancialEntry",
          entityId: e.id,
          changes: {
            onCreate: true,
            paidAt: input.paidAt ?? null,
            paidAmount: payment.paidAmount,
          },
        },
        db,
      );
    }
    return [toEntryDTO(e)];
  }

  const groupId = randomUUID();

  const entryData = (p: (typeof parts)[number]) => ({
    data: {
      ...base,
      amount: p.amount,
      dueDate: p.dueDate,
      installmentGroupId: groupId,
      installmentNumber: p.number,
      installmentTotal: count,
    },
    include: relInclude,
  });

  if (db === prisma) {
    const created = await prisma.$transaction(
      parts.map((p) => prisma.financialEntry.create(entryData(p))),
    );
    return created.map((e) => toEntryDTO(e));
  }
  const created: EntryWithRels[] = [];
  for (const p of parts) {
    created.push(await db.financialEntry.create(entryData(p)));
  }
  return created.map((e) => toEntryDTO(e));
}

/** Quanto o repasse já baixado ocupa do devido. Cancelado ou em aberto vale zero. */
function settledPayout(entry: {
  amount: { toNumber(): number } | number;
  paidAmount: { toNumber(): number } | number | null;
  paidAt: Date | null;
  canceledAt: Date | null;
}): number {
  if (!entry.paidAt || entry.canceledAt) return 0;
  return (
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount)
  );
}

export async function updateEntry(
  id: number,
  tenantId: string,
  input: EntryUpdateInput,
  actorId?: number,
): Promise<EntryDTO> {
  const existing = await prisma.financialEntry.findFirst({
    where: { id, tenantId },
    include: {
      // Um lançamento que É parcela de acordo tem efeitos colaterais
      // próprios ao ser baixado/cancelado por esta tela (repasse ao cliente
      // e encerramento do processo) — os mesmos do módulo Acordos, para os
      // dois caminhos não divergirem.
      agreementInstallment: {
        select: {
          id: true,
          feeAmount: true,
          agreement: { select: { clientId: true, processId: true } },
        },
      },
    },
  });
  if (!existing) throw new FinanceError("Lançamento não encontrado", 404);
  const targetClientId = input.clientId ?? existing.clientId;
  // Cliente é opcional na receita (correspondente) e na despesa. Processo
  // continua exigindo cliente, logo abaixo.
  if (targetClientId) {
    const client = await prisma.client.findFirst({
      where: { id: targetClientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new FinanceError("Cliente não encontrado", 404);
  }
  const targetProcessId =
    input.processId === undefined ? existing.processId : input.processId;
  let processNumber: string | null = null;
  if (targetProcessId) {
    if (!targetClientId)
      throw new FinanceError("Informe o cliente para vincular o processo");
    const process = await prisma.process.findFirst({
      where: { id: targetProcessId, clientId: targetClientId, tenantId },
      select: { id: true, processNumber: true },
    });
    if (!process)
      throw new FinanceError(
        "O processo selecionado não pertence ao cliente informado",
      );
    processNumber = process.processNumber;
  }
  if (input.dueDate !== undefined || input.paid === true) {
    assertConfirmed(
      dateRangeWarnings({
        dueDate: input.dueDate,
        paidAt: input.paid === true ? input.paidAt : undefined,
        processNumber,
      }),
      input.confirm,
    );
  }
  const data: Prisma.FinancialEntryUncheckedUpdateInput = {};
  if (input.description !== undefined) data.description = input.description;
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.dueDate !== undefined)
    data.dueDate = parseBrazilDate(input.dueDate);
  if (input.category !== undefined) data.category = input.category ?? null;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.paymentMethod !== undefined)
    data.paymentMethod = input.paymentMethod ?? null;
  if (input.clientId !== undefined) data.clientId = input.clientId;
  if (input.processId !== undefined) data.processId = input.processId;
  if (input.competenceMonth !== undefined)
    data.competenceMonth = input.competenceMonth
      ? competenceMonthValue(input.competenceMonth)
      : null;
  // Cancelamento lógico: preserva a baixa original (ver soft-cancel.ts).
  if (input.canceled === true)
    Object.assign(
      data,
      softCancelPatch(existing, input.cancelReason ?? null, actorId ?? null),
    );
  if (input.canceled === false) Object.assign(data, reopenPatch(existing));
  if (
    input.cancelReason !== undefined &&
    input.canceled !== true &&
    input.canceled !== false
  ) {
    data.cancelReason = input.cancelReason ?? null;
  }
  if (input.paid === true) {
    data.paidAt = parseBrazilDate(input.paidAt!);
    // Valor pago menor que o valor => status "parcial" (derivado).
    data.paidAmount = input.paidAmount ?? input.amount ?? existing.amount;
    data.canceledAt = null;
    data.canceledById = null;
    data.canceledPaidAt = null;
    data.canceledPaidAmount = null;
  }
  if (input.paid === false || (input.paidAt === null && input.paid !== true)) {
    data.paidAt = null;
    data.paidAmount = null;
  }
  // Toda mudança MANUAL de cancelamento/baixa tira a marca de cancelamento
  // automático da recorrência (F2): a reativação só reabre o que a pausa
  // cancelou — nunca um cancelamento feito (ou refeito) pelo usuário.
  if ("canceledAt" in data) data.cancelSource = null;

  const action = input.paid
    ? "PAY"
    : input.canceled === true
      ? "CANCEL"
      : input.canceled === false
        ? "REOPEN"
        : "UPDATE";
  const e = await prisma.$transaction(async (tx) => {
    const updated = await tx.financialEntry.update({
      where: { id },
      data,
      include: relInclude,
    });
    const previousPayout = settledPayout(existing);
    const nextPayout = settledPayout(updated);
    if (
      updated.partnerPayoutInstallmentId &&
      nextPayout > previousPayout + 0.005
    ) {
      await assertPayoutEditWithinDue(tx, tenantId, {
        ...updated,
        partnerPayoutInstallmentId: updated.partnerPayoutInstallmentId,
      });
    }
    if (
      existing.agreementInstallment &&
      (input.amount !== undefined ||
        input.paidAmount !== undefined ||
        input.paid !== undefined ||
        input.paidAt === null ||
        input.canceled !== undefined)
    ) {
      await assertInstallmentPayoutsWithinDue(
        tx,
        tenantId,
        existing.agreementInstallment.id,
      );
    }
    if (actorId) {
      await recordAudit(
        {
          actorId,
          tenantId,
          action,
          entityType: "FinancialEntry",
          entityId: id,
          changes: {
            before: cancelAuditSnapshot(existing),
            requested: input,
          } as Prisma.InputJsonValue,
        },
        tx,
      );
    }

    const installment = existing.agreementInstallment;
    if (installment) {
      // Mantém o recebimento do cliente colado na parcela (antes, baixar
      // pelo Financeiro deixava o ClientCaseReceipt eternamente em aberto,
      // enquanto baixar pela tela de Acordos o atualizava).
      await syncClientCaseReceipt(tx, {
        sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
        sourceId: installment.id,
        agreementInstallmentId: installment.id,
        clientId: installment.agreement.clientId,
        processId: installment.agreement.processId,
        clientAmount: Math.max(
          0,
          decimalToNumber(updated.amount) -
            decimalToNumber(installment.feeAmount),
        ),
        dueDate: updated.dueDate,
        paidAt: updated.paidAt,
        canceledAt: updated.canceledAt,
      });
      if (input.paid === true) {
        await closeProcessIfAgreementsSettled(
          tx,
          installment.agreement.processId,
          actorId,
        );
      }
    }
    return updated;
  });
  return toEntryDTO(e);
}

export async function deleteEntry(
  id: number,
  tenantId: string,
  actorId?: number,
): Promise<void> {
  const entry = await prisma.financialEntry.findFirst({
    where: { id, tenantId },
    include: { agreementInstallment: { select: { agreementId: true } } },
  });
  if (!entry) throw new FinanceError("Lançamento não encontrado", 404);
  if (entry.agreementInstallment)
    throw new FinanceError(
      "Esta parcela pertence a um acordo e deve ser excluída pelo módulo Acordos",
      409,
    );
  // Ocorrência de despesa recorrente (F2): excluir liberaria o período e a
  // sincronização o recriaria — cancelar é o "pular este mês".
  if (entry.recurrenceId)
    throw new FinanceError(RECURRENCE_MESSAGES.occurrenceDelete, 409);
  // Checagem rápida (UX) para o caso comum — não é a garantia real: a baixa
  // pode acontecer DEPOIS desta leitura e ANTES do delete abaixo (BUG-006).
  // Cancelado pode ser excluído mesmo que tivesse baixa: o cancelamento já
  // tirou o valor de todo agregado e a baixa preservada vai para o AuditLog.
  if (entry.paidAt)
    throw new FinanceError(
      'Este lançamento já foi recebido/pago — use "Cancelar" para preservar o histórico, em vez de excluir.',
      409,
    );
  await prisma.$transaction(async (tx) => {
    if (actorId)
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "FinancialEntry",
          entityId: id,
          changes: {
            clientId: entry.clientId,
            amount: decimalToNumber(entry.amount),
            canceledAt: entry.canceledAt?.toISOString() ?? null,
            canceledPaidAt: entry.canceledPaidAt?.toISOString() ?? null,
            canceledPaidAmount: decimalToNumberOrNull(entry.canceledPaidAmount),
          },
        },
        tx,
      );
    // Garantia real (BUG-006): a condição "ainda não pago" vai dentro do
    // próprio DELETE, não numa checagem separada antes dele — fecha a janela
    // de corrida entre "ler paidAt" e "excluir". Se uma baixa concorrente
    // comitou entre o findUnique acima e este delete, o WHERE abaixo não
    // casa nenhuma linha (Postgres avalia a condição atomicamente, como
    // parte do próprio DELETE) e o registro pago é preservado — a
    // transação inteira desfaz o que já tiver sido feito (audit incluído).
    // Reabrir um cancelado em paralelo devolve a baixa a `paidAt` — o mesmo
    // WHERE também o protege.
    const { count } = await tx.financialEntry.deleteMany({
      where: {
        id,
        tenantId,
        paidAt: null,
        recurrenceId: null,
      },
    });
    if (count === 0) {
      throw new FinanceError(
        'Este lançamento já foi recebido/pago — use "Cancelar" para preservar o histórico, em vez de excluir.',
        409,
      );
    }
  });
}

/** Exclui o título inteiro (todas as parcelas do grupo) ou o lançamento avulso. */
export async function deleteTitle(
  id: number,
  tenantId: string,
  actorId?: number,
): Promise<void> {
  const e = await prisma.financialEntry.findFirst({
    where: { id, tenantId },
    select: { installmentGroupId: true, clientId: true },
  });
  if (!e) throw new FinanceError("Lançamento não encontrado", 404);
  if (e?.installmentGroupId) {
    const agreementCount = await prisma.agreementInstallment.count({
      where: {
        financialEntry: { installmentGroupId: e.installmentGroupId, tenantId },
      },
    });
    if (agreementCount)
      throw new FinanceError(
        "Este título pertence a um acordo e deve ser excluído pelo módulo Acordos",
        409,
      );
    // Checagem rápida (UX) para o caso comum — a garantia real está no
    // count comparado dentro da transação abaixo (BUG-006).
    const paidCount = await prisma.financialEntry.count({
      where: {
        installmentGroupId: e.installmentGroupId,
        tenantId,
        paidAt: { not: null },
      },
    });
    if (paidCount > 0)
      throw new FinanceError(
        'Este título tem parcelas recebidas — use "Cancelar" em cada parcela pendente para preservar o histórico, em vez de excluir o título inteiro.',
        409,
      );
    await prisma.$transaction(async (tx) => {
      if (actorId)
        await recordAudit(
          {
            actorId,
            action: "DELETE_TITLE",
            entityType: "FinancialEntry",
            entityId: id,
            changes: { installmentGroupId: e.installmentGroupId },
          },
          tx,
        );
      // BUG-006: recontagem + delete condicional atômicos, dentro da mesma
      // transação. Se alguma parcela foi paga entre a checagem acima e
      // aqui, `deletedCount` fica menor que `totalCount` — aborta (lança) e
      // o Postgres desfaz TUDO desta transação, inclusive parcelas que já
      // tinham sido apagadas nesta mesma chamada: nunca fica exclusão
      // parcial do título.
      const totalCount = await tx.financialEntry.count({
        where: { installmentGroupId: e.installmentGroupId, tenantId },
      });
      const { count: deletedCount } = await tx.financialEntry.deleteMany({
        where: {
          installmentGroupId: e.installmentGroupId,
          tenantId,
          paidAt: null,
        },
      });
      if (deletedCount < totalCount) {
        throw new FinanceError(
          'Este título tem parcelas recebidas — use "Cancelar" em cada parcela pendente para preservar o histórico, em vez de excluir o título inteiro.',
          409,
        );
      }
    });
  } else {
    await deleteEntry(id, tenantId, actorId);
  }
}

export class FinanceError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
