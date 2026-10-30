import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  dateKeyInSaoPaulo,
  saoPauloDateRange,
  startOfSaoPauloDate,
} from "@/lib/dashboard/date";
import { recordAudit } from "@/lib/audit";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  officeRevenueAmount,
  paidFraction,
} from "@/lib/financeiro/office-revenue";
import {
  computeEntryStatus,
  isPartialPayment,
  remainingAmount,
} from "@/lib/financeiro/entry-status";
import {
  assertConfirmed,
  type ConfirmationWarning,
} from "@/lib/financeiro/confirmations";
import { dateRangeWarnings } from "@/lib/financeiro/date-guards";
import { duplicatePlanWarnings } from "@/lib/financeiro/duplicate-repository";
import {
  cancelAuditSnapshot,
  reopenPatch,
  softCancelPatch,
} from "@/lib/financeiro/soft-cancel";
import {
  partnerShareOnInstallment,
  type PartnerParticipationLike,
} from "@/lib/parceiros/agreement-share";
import { applyAgreementPartners } from "@/lib/parceiros/agreement-partners";
import { assertInstallmentPayoutsWithinDue } from "./partner-payout";
import { closeProcessIfAgreementsSettled } from "./process-closure";
import {
  CLIENT_CASE_RECEIPT_SOURCE,
  syncClientCaseReceipt,
} from "@/lib/financeiro/client-case-receipt";
import { generateAgreementNumber } from "./number";
import {
  computeAgreementAggregateStatus,
  computeAgreementStatus,
  parseBrazilDate,
} from "./status";
import type { AgreementAggregateStatus, AgreementStatus } from "./status";
import { FEE_ABOVE_INSTALLMENT_MESSAGE } from "./validation";
import type {
  AgreementCreateInput,
  AgreementFilters,
  AgreementInstallmentUpdateInput,
  AgreementUpdateInput,
  LinkExistingRevenueInput,
} from "./validation";
import type {
  AgreementDTO,
  AgreementInstallmentDTO,
  AgreementListResult,
  AgreementSummaryRow,
  AgreementTotals,
} from "./types";

const PAGE_SIZE = 20;
const AGREEMENT_NUMBER_MAX_ATTEMPTS = 6;

export class AgreementError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Participação dos parceiros do processo — a regra vive no PROCESSO e o
 * acordo só a herda (nunca há percentual cadastrado no próprio acordo). */
const partnerLawyersSelect = {
  select: {
    id: true,
    participationType: true,
    percentage: true,
    includeSuccumbency: true,
    lawyer: { select: { name: true, oab: true } },
  },
  orderBy: { createdAt: "asc" },
} satisfies Prisma.Process$partnerLawyersArgs;

const installmentInclude = {
  financialEntry: true,
  partnerPayouts: {
    select: {
      partnerLawyerId: true,
      amount: true,
      paidAt: true,
      paidAmount: true,
      canceledAt: true,
    },
  },
  agreement: {
    include: {
      client: { select: { name: true, company: true } },
      process: {
        select: {
          processNumber: true,
          partnerLawyers: partnerLawyersSelect,
        },
      },
      responsible: { select: { name: true } },
    },
  },
} satisfies Prisma.AgreementInstallmentInclude;

type InstallmentWithRelations = Prisma.AgreementInstallmentGetPayload<{
  include: typeof installmentInclude;
}>;

/** Parte da parcela que NÃO é honorário contratual — repassada ao cliente.
 * Sucumbência é valor ADICIONAL pago pela parte contrária (arbitrado pelo
 * juiz), então não sai do valor acordado com o cliente e não entra aqui. */
function installmentClientAmount(amount: number, feeAmount: number): number {
  return Math.max(0, amount - feeAmount);
}

/** Normaliza as participações vindas do Prisma para o cálculo puro. */
function toParticipations(
  partners: {
    participationType: string;
    percentage: Prisma.Decimal | null;
    includeSuccumbency: boolean;
  }[],
): PartnerParticipationLike[] {
  return partners.map((partner) => ({
    participationType: partner.participationType,
    percentage: decimalToNumberOrNull(partner.percentage),
    includeSuccumbency: partner.includeSuccumbency,
  }));
}

function toInstallmentDTO(
  row: InstallmentWithRelations,
): AgreementInstallmentDTO {
  const entry = row.financialEntry;
  const amount = decimalToNumber(entry.amount);
  const feeAmount = decimalToNumber(row.feeAmount);
  const succumbencyFeeAmount = decimalToNumber(row.succumbencyFeeAmount);
  const partnerShare = partnerShareOnInstallment(
    feeAmount,
    succumbencyFeeAmount,
    toParticipations(row.agreement.process?.partnerLawyers ?? []),
  );
  const partnerPaidOut = activePayoutTotal(row.partnerPayouts);
  return {
    id: row.id,
    agreementId: row.agreementId,
    financialEntryId: row.financialEntryId,
    installmentNumber: row.installmentNumber,
    installmentTotal: entry.installmentTotal,
    amount,
    baseAmount: decimalToNumber(row.baseAmount),
    adjustmentAmount: decimalToNumber(row.adjustmentAmount),
    discountAmount: decimalToNumber(row.discountAmount),
    isCustomized: row.isCustomized,
    customNote: row.customNote,
    feeAmount,
    succumbencyFeeAmount,
    clientAmount: installmentClientAmount(amount, feeAmount),
    partnerShareAmount: partnerShare,
    officeNetAmount: Math.max(
      0,
      feeAmount + succumbencyFeeAmount - partnerShare,
    ),
    feeOverrideReason: row.feeOverrideReason,
    partnerPaidOut,
    partnerShareDue: roundMoney(
      Math.max(
        0,
        (entry.paidAt ? partnerShare * paidFraction(entry) : 0) -
          partnerPaidOut,
      ),
    ),
    dueDate: entry.dueDate.toISOString(),
    paidAt: entry.paidAt?.toISOString() ?? null,
    paidAmount: decimalToNumberOrNull(entry.paidAmount),
    remainingAmount: remainingAmount(entry),
    isPartial: isPartialPayment(entry.amount, entry.paidAt, entry.paidAmount),
    canceledAt: entry.canceledAt?.toISOString() ?? null,
    canceledPaidAt: entry.canceledPaidAt?.toISOString() ?? null,
    canceledPaidAmount: decimalToNumberOrNull(entry.canceledPaidAmount),
    status: computeAgreementStatus(
      entry.dueDate,
      entry.paidAt,
      entry.canceledAt,
      undefined,
      entry,
    ),
    financeStatus: computeEntryStatus(
      entry.dueDate,
      entry.paidAt,
      new Date(),
      entry.canceledAt,
      entry,
    ),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** Repasses (baixas) não cancelados que quitam a parte do parceiro. */
function activePayoutTotal(
  payouts: {
    amount: Prisma.Decimal;
    paidAt: Date | null;
    paidAmount: Prisma.Decimal | null;
    canceledAt: Date | null;
  }[],
): number {
  return roundMoney(
    payouts
      .filter((payout) => !payout.canceledAt && payout.paidAt)
      .reduce(
        (sum, payout) =>
          sum +
          (decimalToNumberOrNull(payout.paidAmount) ??
            decimalToNumber(payout.amount)),
        0,
      ),
  );
}

const agreementSummaryInclude = {
  client: { select: { name: true, company: true } },
  process: { select: { processNumber: true } },
  responsible: { select: { name: true } },
  installments: {
    include: { financialEntry: true },
    orderBy: { installmentNumber: "asc" },
  },
} satisfies Prisma.AgreementInclude;

type AgreementWithInstallments = Prisma.AgreementGetPayload<{
  include: typeof agreementSummaryInclude;
}>;

/** Agrega as parcelas de UM acordo num resumo de uma linha só — é o que a
 * listagem de Acordos mostra; as parcelas em si só são buscadas ao expandir
 * a linha. Parcelas canceladas não contam para valor total/próximo
 * vencimento, mas continuam no `installmentCount` (é a quantidade real de
 * parcelas do acordo). */
function toSummaryRow(
  agreement: AgreementWithInstallments,
  now = new Date(),
): AgreementSummaryRow {
  const statuses: AgreementStatus[] = [];
  let totalAmount = 0;
  let paidAmount = 0;
  let paidCount = 0;
  let nextDueDate: string | null = null;

  for (const installment of agreement.installments) {
    const entry = installment.financialEntry;
    const status = computeAgreementStatus(
      entry.dueDate,
      entry.paidAt,
      entry.canceledAt,
      now,
      entry,
    );
    statuses.push(status);
    if (status === "cancelado") continue;

    const amount = decimalToNumber(entry.amount);
    totalAmount += amount;
    if (status === "pago") {
      paidCount += 1;
      paidAmount += decimalToNumberOrNull(entry.paidAmount) ?? amount;
    } else {
      // Parcial: soma o que entrou, mas o saldo segue em aberto (conta no
      // próximo vencimento e não como parcela paga).
      if (status === "parcial")
        paidAmount += decimalToNumberOrNull(entry.paidAmount) ?? 0;
      const dueDateIso = entry.dueDate.toISOString();
      if (nextDueDate === null || dueDateIso < nextDueDate) {
        nextDueDate = dueDateIso;
      }
    }
  }

  return {
    id: agreement.id,
    agreementNumber: agreement.agreementNumber,
    type: agreement.type as "receita" | "despesa",
    clientId: agreement.clientId,
    clientName: agreement.client.name,
    company: agreement.client.company,
    processId: agreement.processId,
    processNumber: agreement.process?.processNumber ?? null,
    responsibleId: agreement.responsibleId,
    responsibleName: agreement.responsible?.name ?? null,
    createdAt: agreement.createdAt.toISOString(),
    updatedAt: agreement.updatedAt.toISOString(),
    installmentCount: agreement.installments.length,
    paidCount,
    totalAmount,
    paidAmount,
    nextDueDate,
    status: computeAgreementAggregateStatus(statuses),
  };
}

/** Filtros que dão para empurrar pro SQL (campos do próprio Agreement, ou
 * "tem pelo menos uma parcela vencendo no intervalo"). Status agregado NÃO
 * entra aqui — é derivado de todas as parcelas, então só dá pra filtrar
 * depois de montar o resumo de cada acordo (ver listAgreements). */
function buildAgreementWhere(
  filters: AgreementFilters,
): Prisma.AgreementWhereInput {
  const where: Prisma.AgreementWhereInput = {};
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.processId) where.processId = filters.processId;
  if (filters.responsibleId) where.responsibleId = filters.responsibleId;
  if (filters.type) where.type = filters.type;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const processNumber = filters.q.replace(/\D/g, "");
    where.OR = [
      { agreementNumber: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
      { client: { company: { contains: filters.q, mode: "insensitive" } } },
      ...(processNumber
        ? [
            {
              process: {
                processNumber: { contains: processNumber },
              },
            } satisfies Prisma.AgreementWhereInput,
          ]
        : []),
    ];
  }
  if (filters.from || filters.to) {
    const dueDate: Prisma.DateTimeFilter<"FinancialEntry"> = {};
    if (filters.from) dueDate.gte = parseBrazilDate(filters.from);
    if (filters.to) {
      const to = parseBrazilDate(filters.to);
      to.setUTCHours(23, 59, 59, 999);
      dueDate.lte = to;
    }
    where.installments = { some: { financialEntry: { dueDate } } };
  }
  return where;
}

const AGGREGATE_STATUS_RANK: Record<AgreementAggregateStatus, number> = {
  atrasado: 0,
  parcial: 1,
  em_andamento: 2,
  pendente: 3,
  quitado: 4,
  cancelado: 5,
};

/** Ordena os resumos de acordo em memória — todas as chaves de ordenação
 * dependem de campos agregados (valor total, próximo vencimento, status),
 * então não dá pra empurrar pro SQL como no antigo `orderBy` por parcela. */
function compareSummaries(
  a: AgreementSummaryRow,
  b: AgreementSummaryRow,
  filters: AgreementFilters,
): number {
  const dir = filters.direction === "asc" ? 1 : -1;
  switch (filters.sort) {
    case "amount":
      return (a.totalAmount - b.totalAmount) * dir;
    case "dueDate":
      if (a.nextDueDate === b.nextDueDate) return 0;
      if (a.nextDueDate === null) return 1;
      if (b.nextDueDate === null) return -1;
      return a.nextDueDate.localeCompare(b.nextDueDate) * dir;
    case "installmentCount":
      return (a.installmentCount - b.installmentCount) * dir;
    case "status":
      return (
        (AGGREGATE_STATUS_RANK[a.status] - AGGREGATE_STATUS_RANK[b.status]) *
        dir
      );
    case "createdAt":
      return a.createdAt.localeCompare(b.createdAt) * dir;
    case "agreementNumber":
      return a.agreementNumber.localeCompare(b.agreementNumber) * dir;
    case "client":
    default:
      return (
        a.clientName.localeCompare(b.clientName, "pt-BR", {
          sensitivity: "base",
        }) * dir
      );
  }
}

/** Intervalo [gte, lt) do período global dos indicadores, em São Paulo.
 * Sem mês nem ano informados -> mês atual. Ano sem mês -> ano inteiro. */
function resolvePeriodRange(filters: AgreementFilters): {
  gte: Date;
  lt: Date;
  month: number | null;
  year: number;
} {
  const [currentYear, currentMonth] = dateKeyInSaoPaulo()
    .split("-")
    .map(Number);
  const year = filters.periodYear ?? currentYear;
  const pad = (value: number) => String(value).padStart(2, "0");

  if (filters.periodMonth || !filters.periodYear) {
    const month = filters.periodMonth ?? currentMonth;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return {
      gte: startOfSaoPauloDate(`${year}-${pad(month)}-01`),
      lt: startOfSaoPauloDate(`${nextYear}-${pad(nextMonth)}-01`),
      month,
      year,
    };
  }

  // Ano inteiro: periodYear informado explicitamente sem periodMonth.
  return {
    gte: startOfSaoPauloDate(`${year}-01-01`),
    lt: startOfSaoPauloDate(`${year + 1}-01-01`),
    month: null,
    year,
  };
}

/** Escopo dos indicadores: mesma entidade (cliente/processo) da tabela, mas
 * SEMPRE recortado pelo período global — nunca pelos filtros de vencimento,
 * status, responsável ou busca da tabela (o seletor de período é a única
 * fonte de verdade dos 4 cards). */
function buildTotalsWhere(
  filters: AgreementFilters,
  range: { gte: Date; lt: Date },
  tenantId: string,
  scopeWhere?: Prisma.AgreementWhereInput,
): Prisma.AgreementInstallmentWhereInput {
  const agreement: Prisma.AgreementWhereInput = { tenantId, ...scopeWhere };
  if (filters.clientId) agreement.clientId = filters.clientId;
  if (filters.processId) agreement.processId = filters.processId;
  return {
    agreement,
    financialEntry: { dueDate: { gte: range.gte, lt: range.lt } },
  };
}

export async function listAgreements(
  filters: AgreementFilters,
  tenantId: string,
  scopeWhere?: Prisma.AgreementWhereInput,
): Promise<AgreementListResult> {
  const where = {
    ...buildAgreementWhere(filters),
    tenantId,
    ...scopeWhere,
  };
  const period = resolvePeriodRange(filters);
  const totalsWhere = buildTotalsWhere(filters, period, tenantId, scopeWhere);
  const [agreements, values] = await Promise.all([
    prisma.agreement.findMany({
      where,
      include: agreementSummaryInclude,
    }),
    prisma.agreementInstallment.findMany({
      where: totalsWhere,
      select: {
        financialEntry: true,
        feeAmount: true,
        succumbencyFeeAmount: true,
        agreement: {
          select: {
            process: { select: { partnerLawyers: partnerLawyersSelect } },
          },
        },
      },
    }),
  ]);

  // Status agregado é derivado (não uma coluna) — filtra e ordena em
  // memória, no mesmo espírito do que já era feito por parcela antes.
  let summaries = agreements.map((agreement) => toSummaryRow(agreement));
  if (filters.status) {
    summaries = summaries.filter((row) => row.status === filters.status);
  }
  summaries = summaries.sort((a, b) => compareSummaries(a, b, filters));

  const total = summaries.length;
  const rows = summaries.slice(
    (filters.page - 1) * PAGE_SIZE,
    filters.page * PAGE_SIZE,
  );

  // Indicadores SEMPRE separados por natureza financeira — nunca um total
  // bruto misturando o repasse ao cliente com a receita real do escritório
  // (mesma regra de office-revenue.ts, aplicada aqui parcela a parcela).
  const emptyTotals = (): AgreementTotals => ({
    previsto: 0,
    pago: 0,
    pendente: 0,
    atrasado: 0,
  });
  const office = emptyTotals();
  const client = emptyTotals();
  const partner = emptyTotals();
  for (const {
    financialEntry: entry,
    feeAmount,
    succumbencyFeeAmount,
    agreement,
  } of values) {
    const status = computeAgreementStatus(
      entry.dueDate,
      entry.paidAt,
      entry.canceledAt,
      undefined,
      entry,
    );
    if (status === "cancelado") continue;

    const grossOfficeAmount = officeRevenueAmount({
      amount: entry.amount,
      agreementInstallment: { feeAmount, succumbencyFeeAmount },
    });
    // Participação do parceiro é dinheiro que só transita pelo escritório —
    // sai do bloco "Escritório" e ganha bloco próprio (regra herdada do
    // processo; sem parceiro, escritório fica com 100%).
    const partnerAmount = partnerShareOnInstallment(
      decimalToNumber(feeAmount),
      decimalToNumber(succumbencyFeeAmount),
      toParticipations(agreement.process?.partnerLawyers ?? []),
    );
    const officeAmount = Math.max(0, grossOfficeAmount - partnerAmount);
    const clientAmount = installmentClientAmount(
      decimalToNumber(entry.amount),
      decimalToNumber(feeAmount),
    );

    office.previsto += officeAmount;
    client.previsto += clientAmount;
    partner.previsto += partnerAmount;
    if (status === "pago") {
      office.pago += officeAmount;
      client.pago += clientAmount;
      partner.pago += partnerAmount;
    } else if (status === "parcial") {
      // Na proporção recebida — o saldo continua "a receber".
      const fraction = paidFraction(entry);
      office.pago += officeAmount * fraction;
      client.pago += clientAmount * fraction;
      partner.pago += partnerAmount * fraction;
      office.pendente += officeAmount * (1 - fraction);
      client.pendente += clientAmount * (1 - fraction);
      partner.pendente += partnerAmount * (1 - fraction);
    } else if (status === "previsto" || status === "pendente") {
      office.pendente += officeAmount;
      client.pendente += clientAmount;
      partner.pendente += partnerAmount;
    } else if (status === "atrasado") {
      office.atrasado += officeAmount;
      client.atrasado += clientAmount;
      partner.atrasado += partnerAmount;
    }
  }

  return {
    rows,
    totals: { office, client, partner },
    total,
    page: filters.page,
    pageSize: PAGE_SIZE,
    period: { month: period.month, year: period.year },
  };
}

/** Fase 1.2O: cliente/processo precisam pertencer ao MESMO tenant — FK
 * sozinha garante só que existem, nunca que são do mesmo escritório. */
async function assertRelations(
  clientId: number,
  tenantId: string | null,
  processId?: number | null,
) {
  const client = await prisma.client.findFirst({
    where: tenantId ? { id: clientId, tenantId } : { id: clientId },
  });
  if (!client) throw new AgreementError("Cliente não encontrado", 404);
  if (processId) {
    const process = await prisma.process.findFirst({
      where: tenantId
        ? { id: processId, clientId, tenantId }
        : { id: processId, clientId },
      select: { id: true },
    });
    if (!process)
      throw new AgreementError(
        "O processo selecionado não pertence ao cliente informado",
      );
  }
}

function isAgreementNumberCollision(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray((error.meta as { target?: unknown })?.target) &&
    ((error.meta as { target?: string[] }).target ?? []).includes(
      "agreementNumber",
    )
  );
}

/** Cria o registro do acordo com número único gerado no backend, com retry
 * em colisão. Cada tentativa é sua própria operação (não dentro de uma
 * transação já aberta) para não "envenenar" uma transação em andamento
 * quando o Postgres rejeita a violação de unicidade. */
async function createAgreementWithUniqueNumber(
  data: Omit<Prisma.AgreementUncheckedCreateInput, "agreementNumber">,
  requestedNumber?: string,
) {
  if (requestedNumber) {
    try {
      return await prisma.agreement.create({
        data: { ...data, agreementNumber: requestedNumber },
      });
    } catch (error) {
      if (isAgreementNumberCollision(error)) {
        throw new AgreementError(
          `Já existe um acordo com o número ${requestedNumber}.`,
          409,
        );
      }
      throw error;
    }
  }
  for (let attempt = 0; attempt < AGREEMENT_NUMBER_MAX_ATTEMPTS; attempt += 1) {
    const agreementNumber = generateAgreementNumber();
    try {
      return await prisma.agreement.create({
        data: { ...data, agreementNumber },
      });
    } catch (error) {
      if (isAgreementNumberCollision(error)) continue;
      throw error;
    }
  }
  throw new AgreementError(
    "Não foi possível gerar um número de acordo único. Tente novamente.",
    500,
  );
}

/** Honorário contratual acima do valor final só com justificativa — checado
 * também aqui (não só no schema): importação e chamadas internas passam por
 * este repositório. */
function assertFeeWithinInstallment(
  feeAmount: number,
  finalAmount: number,
  overrideReason: string | null | undefined,
): void {
  if (feeAmount > finalAmount + 0.005 && !overrideReason?.trim()) {
    throw new AgreementError(FEE_ABOVE_INSTALLMENT_MESSAGE);
  }
}

/** Avisos da criação: vencimento fora da faixa e parcelamento duplicado do
 * mesmo cliente (mesmo valor, meses sobrepostos). Só lê — quem decide se
 * o aviso bloqueia (409) ou vira "revisar" (importação) é o chamador. */
export async function collectCreateWarnings(
  input: Pick<AgreementCreateInput, "clientId" | "processId" | "installments">,
  tenantId: string | null,
  now?: Date,
): Promise<ConfirmationWarning[]> {
  const processNumber = input.processId
    ? ((
        await prisma.process.findFirst({
          where: { id: input.processId },
          select: { processNumber: true },
        })
      )?.processNumber ?? null)
    : null;
  const dueKeys = input.installments.map((item) => item.dueDate.slice(0, 10));
  // Faixa: basta checar o menor e o maior vencimento.
  const sortedKeys = [...dueKeys].sort();
  const extremes = [...new Set([sortedKeys[0], sortedKeys.at(-1)!])];
  const warnings: ConfirmationWarning[] = extremes.flatMap((dueDate) =>
    dateRangeWarnings({ dueDate, processNumber }, now),
  );
  warnings.push(
    ...(await duplicatePlanWarnings(prisma, {
      tenantId,
      clientId: input.clientId,
      type: "receita",
      candidate: input.installments.map((item, index) => ({
        amount: item.baseAmount + item.adjustmentAmount - item.discountAmount,
        dueDate: dueKeys[index],
      })),
    })),
  );
  return warnings;
}

async function assertCreateWarningsConfirmed(
  input: AgreementCreateInput,
  tenantId: string | null,
  now?: Date,
): Promise<void> {
  assertConfirmed(
    await collectCreateWarnings(input, tenantId, now),
    input.confirm,
  );
}

export interface CreateAgreementOptions {
  now?: Date;
  /** Importação em massa: os avisos já foram coletados por
   * `collectCreateWarnings` e a linha foi marcada "revisar" — aqui não
   * bloqueiam. */
  skipWarnings?: boolean;
}

export async function createAgreement(
  input: AgreementCreateInput,
  tenantId: string | null,
  actorId: number,
  options: CreateAgreementOptions = {},
): Promise<AgreementDTO> {
  await assertRelations(input.clientId, tenantId, input.processId);
  for (const item of input.installments) {
    assertFeeWithinInstallment(
      item.feeAmount ?? 0,
      item.baseAmount + item.adjustmentAmount - item.discountAmount,
      item.feeOverrideReason,
    );
  }

  if (!options.skipWarnings) {
    await assertCreateWarningsConfirmed(input, tenantId, options.now);
  }

  const groupId = randomUUID();

  // Todo acordo novo nasce como receita — regra de negócio aplicada aqui,
  // não apenas escondida no formulário.
  const agreement = await createAgreementWithUniqueNumber(
    {
      clientId: input.clientId,
      processId: input.processId ?? null,
      responsibleId: input.responsibleId ?? null,
      type: "receita",
      notes: input.notes ?? null,
      tenantId,
      createdById: actorId,
    },
    input.agreementNumber,
  );

  try {
    await prisma.$transaction(async (tx) => {
      const total = input.installments.length;
      let number = 0;
      for (const item of input.installments) {
        number += 1;
        const finalAmount =
          item.baseAmount + item.adjustmentAmount - item.discountAmount;
        // Sem honorários informados: preserva a regra vigente até aqui
        // (acordo é 100% honorário do escritório, nada repassado ao cliente).
        const feeAmount = item.feeAmount ?? finalAmount;
        const succumbencyFeeAmount = item.succumbencyFeeAmount ?? 0;
        // Sucumbência é valor adicional pago pela parte contrária, não sai
        // do valor acordado — só o honorário contratual reduz o repasse.
        const clientAmount = Math.max(0, finalAmount - feeAmount);
        const isCustomized =
          item.adjustmentAmount > 0 ||
          item.discountAmount > 0 ||
          Boolean(item.customNote);
        const description = isCustomized
          ? `Acordo ${agreement.agreementNumber} — parcela ${number}/${total} — ${item.customNote || "personalizada"}`
          : `Acordo ${agreement.agreementNumber} — parcela ${number}/${total}`;

        const entry = await tx.financialEntry.create({
          data: {
            type: "receita",
            description,
            amount: finalAmount,
            dueDate: parseBrazilDate(item.dueDate),
            category:
              succumbencyFeeAmount > 0 && feeAmount === 0
                ? "honorarios_sucumbenciais"
                : "honorarios_contratuais",
            notes: input.notes ?? null,
            clientId: input.clientId,
            processId: input.processId ?? null,
            installmentGroupId: groupId,
            installmentNumber: number,
            installmentTotal: total,
            tenantId,
            createdById: actorId,
          },
        });
        const installment = await tx.agreementInstallment.create({
          data: {
            agreementId: agreement.id,
            financialEntryId: entry.id,
            installmentNumber: number,
            baseAmount: item.baseAmount,
            adjustmentAmount: item.adjustmentAmount,
            discountAmount: item.discountAmount,
            isCustomized,
            customNote: item.customNote ?? null,
            feeAmount,
            succumbencyFeeAmount,
            feeOverrideReason:
              feeAmount > finalAmount + 0.005
                ? (item.feeOverrideReason ?? null)
                : null,
          },
        });
        await syncClientCaseReceipt(tx, {
          sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
          sourceId: installment.id,
          agreementInstallmentId: installment.id,
          clientId: input.clientId,
          processId: input.processId ?? null,
          clientAmount,
          dueDate: entry.dueDate,
          paidAt: null,
          canceledAt: null,
        });
      }

      if (input.partners?.length && input.processId) {
        await applyAgreementPartners(tx, {
          processId: input.processId,
          tenantId,
          agreementId: agreement.id,
          partners: input.partners,
          actorId,
        });
      }

      await recordAudit(
        {
          actorId,
          action: "CREATE",
          entityType: "Agreement",
          entityId: agreement.id,
          changes: {
            clientId: input.clientId,
            processId: input.processId ?? null,
            agreementNumber: agreement.agreementNumber,
            installmentCount: total,
            partners: input.partners ?? [],
          },
        },
        tx,
      );
    });
  } catch (error) {
    // Não deixa órfão um Agreement sem parcelas se a transação falhar.
    await prisma.agreement
      .delete({ where: { id: agreement.id } })
      .catch(() => {});
    throw error;
  }

  const result = await getAgreement(agreement.id, tenantId);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}

export async function getAgreement(
  id: number,
  tenantId: string | null,
): Promise<AgreementDTO | null> {
  const agreement = await prisma.agreement.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: {
      client: { select: { name: true, company: true } },
      process: {
        select: {
          processNumber: true,
          partnerLawyers: partnerLawyersSelect,
        },
      },
      responsible: { select: { name: true } },
      installments: {
        include: installmentInclude,
        orderBy: { installmentNumber: "asc" },
      },
    },
  });
  if (!agreement) return null;

  // Participação por parceiro sobre os honorários VIGENTES deste acordo
  // (parcelas canceladas ficam de fora) — é a mesma base usada no
  // Financeiro, só apresentada por advogado.
  const activeInstallments = agreement.installments.filter(
    (installment) => installment.financialEntry.canceledAt === null,
  );
  const feeTotal = activeInstallments.reduce(
    (sum, installment) => sum + decimalToNumber(installment.feeAmount),
    0,
  );
  const succumbencyTotal = activeInstallments.reduce(
    (sum, installment) =>
      sum + decimalToNumber(installment.succumbencyFeeAmount),
    0,
  );
  const partners = (agreement.process?.partnerLawyers ?? []).map((partner) => {
    const participation = toParticipations([partner])[0];
    return {
      id: partner.id,
      lawyerName: partner.lawyer.name,
      lawyerOab: partner.lawyer.oab,
      participationType: partner.participationType,
      percentage: decimalToNumberOrNull(partner.percentage),
      includeSuccumbency: partner.includeSuccumbency,
      shareAmount: partnerShareOnInstallment(feeTotal, succumbencyTotal, [
        participation,
      ]),
    };
  });

  return {
    id: agreement.id,
    agreementNumber: agreement.agreementNumber,
    type: agreement.type as "receita" | "despesa",
    notes: agreement.notes,
    clientId: agreement.clientId,
    clientName: agreement.client.name,
    company: agreement.client.company,
    processId: agreement.processId,
    processNumber: agreement.process?.processNumber ?? null,
    responsibleId: agreement.responsibleId,
    responsibleName: agreement.responsible?.name ?? null,
    createdAt: agreement.createdAt.toISOString(),
    updatedAt: agreement.updatedAt.toISOString(),
    installments: agreement.installments.map(toInstallmentDTO),
    partners,
    feeTotal,
    succumbencyTotal,
    partnerShareTotal: partners.reduce(
      (sum, partner) => sum + partner.shareAmount,
      0,
    ),
  };
}

export async function updateAgreement(
  id: number,
  tenantId: string | null,
  input: AgreementUpdateInput,
  actorId: number,
): Promise<AgreementDTO> {
  const existing = await prisma.agreement.findFirst({
    where: tenantId ? { id, tenantId } : { id },
  });
  if (!existing) throw new AgreementError("Acordo não encontrado", 404);
  await assertRelations(existing.clientId, tenantId, input.processId);

  const { partners, ...agreementData } = input;
  const processId =
    input.processId !== undefined ? input.processId : existing.processId;
  if (partners?.length && !processId) {
    throw new AgreementError(
      "Parceiro é regra do processo — vincule o acordo a um processo para informar parceiros.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.agreement.update({ where: { id }, data: agreementData });
    if (partners?.length && processId) {
      await applyAgreementPartners(tx, {
        processId,
        tenantId,
        agreementId: id,
        partners,
        actorId,
      });
    }
    if (input.processId !== undefined) {
      await tx.financialEntry.updateMany({
        where: { agreementInstallment: { agreementId: id } },
        data: { processId: input.processId },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "Agreement",
        entityId: id,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
  });

  const result = await getAgreement(id, tenantId);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}

export async function updateAgreementInstallment(
  agreementId: number,
  installmentId: number,
  tenantId: string | null,
  input: AgreementInstallmentUpdateInput,
  actorId: number,
): Promise<AgreementInstallmentDTO> {
  const row = await prisma.agreementInstallment.findFirst({
    where: {
      id: installmentId,
      agreementId,
      ...(tenantId ? { agreement: { tenantId } } : {}),
    },
    include: installmentInclude,
  });
  if (!row) throw new AgreementError("Parcela não encontrada", 404);

  const changesValueOrDate =
    input.baseAmount !== undefined ||
    input.adjustmentAmount !== undefined ||
    input.discountAmount !== undefined ||
    input.dueDate !== undefined;

  // Parcela já recebida: alteração de valor/vencimento exige confirmação
  // explícita — nunca sobrescrita silenciosa de um recebimento.
  if (
    row.financialEntry.paidAt &&
    changesValueOrDate &&
    !input.confirmPaidEdit
  ) {
    throw new AgreementError(
      "Esta parcela já foi recebida. Confirme explicitamente para alterar valor ou vencimento.",
      409,
    );
  }

  const nextBase = input.baseAmount ?? decimalToNumber(row.baseAmount);
  const nextAdjustment =
    input.adjustmentAmount ?? decimalToNumber(row.adjustmentAmount);
  const nextDiscount =
    input.discountAmount ?? decimalToNumber(row.discountAmount);
  const finalAmount = nextBase + nextAdjustment - nextDiscount;
  const nextFeeAmount = input.feeAmount ?? decimalToNumber(row.feeAmount);
  const nextSuccumbencyFeeAmount =
    input.succumbencyFeeAmount ?? decimalToNumber(row.succumbencyFeeAmount);

  if (input.dueDate !== undefined || input.paid === true) {
    assertConfirmed(
      dateRangeWarnings({
        dueDate: input.dueDate,
        paidAt: input.paid === true ? input.paidAt : undefined,
        processNumber: row.agreement.process?.processNumber ?? null,
      }),
      input.confirm,
    );
  }

  const installmentData: Prisma.AgreementInstallmentUpdateInput = {};
  const entryData: Prisma.FinancialEntryUncheckedUpdateInput = {};

  if (changesValueOrDate) {
    if (finalAmount <= 0) {
      throw new AgreementError(
        "O valor final da parcela deve ser maior que zero",
      );
    }
    installmentData.baseAmount = nextBase;
    installmentData.adjustmentAmount = nextAdjustment;
    installmentData.discountAmount = nextDiscount;
    installmentData.isCustomized =
      nextAdjustment > 0 ||
      nextDiscount > 0 ||
      Boolean(input.customNote ?? row.customNote);
    entryData.amount = finalAmount;
  }
  // Honorário contratual nunca pode ultrapassar o valor final da parcela —
  // é uma fatia do que foi acordado. Sucumbência NÃO entra nessa conta: é
  // valor adicional arbitrado pelo juiz contra a parte contrária, pago por
  // fora do valor acordado (bônus ao advogado, não desconto do cliente).
  if (
    input.feeAmount !== undefined ||
    input.succumbencyFeeAmount !== undefined ||
    input.feeOverrideReason !== undefined ||
    changesValueOrDate
  ) {
    const overrideReason =
      input.feeOverrideReason ?? row.feeOverrideReason ?? null;
    assertFeeWithinInstallment(nextFeeAmount, finalAmount, overrideReason);
    installmentData.feeAmount = nextFeeAmount;
    installmentData.succumbencyFeeAmount = nextSuccumbencyFeeAmount;
    installmentData.feeOverrideReason =
      nextFeeAmount > finalAmount + 0.005 ? overrideReason : null;
  }
  if (input.customNote !== undefined) {
    installmentData.customNote = input.customNote;
  }
  if (input.dueDate !== undefined)
    entryData.dueDate = parseBrazilDate(input.dueDate);
  // Cancelamento lógico: preserva a baixa original (ver soft-cancel.ts).
  if (input.canceled === true)
    Object.assign(
      entryData,
      softCancelPatch(row.financialEntry, input.cancelReason ?? null, actorId),
    );
  if (input.canceled === false)
    Object.assign(entryData, reopenPatch(row.financialEntry));
  if (
    input.cancelReason !== undefined &&
    input.canceled !== true &&
    input.canceled !== false
  ) {
    entryData.cancelReason = input.cancelReason ?? null;
  }
  if (input.paid === true) {
    entryData.paidAt = parseBrazilDate(input.paidAt!);
    // Valor pago menor que o valor da parcela => parcial (derivado).
    entryData.paidAmount = input.paidAmount ?? finalAmount;
    entryData.canceledAt = null;
    entryData.canceledById = null;
    entryData.canceledPaidAt = null;
    entryData.canceledPaidAmount = null;
  }
  if (input.paid === false || (input.paidAt === null && input.paid !== true)) {
    entryData.paidAt = null;
    entryData.paidAmount = null;
  }

  const before = {
    baseAmount: decimalToNumber(row.baseAmount),
    adjustmentAmount: decimalToNumber(row.adjustmentAmount),
    discountAmount: decimalToNumber(row.discountAmount),
    amount: decimalToNumber(row.financialEntry.amount),
    dueDate: row.financialEntry.dueDate.toISOString(),
    ...cancelAuditSnapshot(row.financialEntry),
  };

  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(installmentData).length > 0) {
      await tx.agreementInstallment.update({
        where: { id: installmentId },
        data: installmentData,
      });
    }
    if (Object.keys(entryData).length > 0) {
      await tx.financialEntry.update({
        where: { id: row.financialEntryId },
        data: entryData,
      });
    }
    if (
      row.agreement.tenantId &&
      (input.paid !== undefined ||
        input.paidAt === null ||
        input.paidAmount !== undefined ||
        input.canceled !== undefined ||
        "feeAmount" in installmentData ||
        changesValueOrDate)
    ) {
      await assertInstallmentPayoutsWithinDue(
        tx,
        row.agreement.tenantId,
        installmentId,
      );
    }

    const resolvedDueDate =
      (entryData.dueDate as Date | undefined) ?? row.financialEntry.dueDate;
    const resolvedPaidAt =
      "paidAt" in entryData
        ? (entryData.paidAt as Date | null)
        : row.financialEntry.paidAt;
    const resolvedCanceledAt =
      "canceledAt" in entryData
        ? (entryData.canceledAt as Date | null)
        : row.financialEntry.canceledAt;
    await syncClientCaseReceipt(tx, {
      sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
      sourceId: installmentId,
      agreementInstallmentId: installmentId,
      clientId: row.agreement.clientId,
      processId: row.agreement.processId,
      // Sucumbência não sai do valor acordado com o cliente (ver comentário
      // acima) — só o honorário contratual reduz o repasse.
      clientAmount: Math.max(0, finalAmount - nextFeeAmount),
      dueDate: resolvedDueDate,
      paidAt: resolvedPaidAt,
      canceledAt: resolvedCanceledAt,
    });

    await recordAudit(
      {
        actorId,
        action: input.paid
          ? "PAY"
          : input.canceled === true
            ? "CANCEL"
            : input.canceled === false
              ? "REOPEN"
              : "UPDATE",
        tenantId: row.agreement.tenantId,
        entityType: "AgreementInstallment",
        entityId: installmentId,
        changes: {
          before,
          requested: input,
        } as Prisma.InputJsonValue,
      },
      tx,
    );

    // Quitou a última obrigação do acordo? O processo encerra junto, na
    // MESMA transação da baixa (nunca "meio encerrado"). Pagamento parcial
    // não dispara nada — a regra olha o acordo inteiro.
    if (input.paid === true) {
      await closeProcessIfAgreementsSettled(
        tx,
        row.agreement.processId,
        actorId,
      );
    }

    return tx.agreementInstallment.findUniqueOrThrow({
      where: { id: installmentId },
      include: installmentInclude,
    });
  });
  return toInstallmentDTO(updated);
}

/** Liga uma receita já existente ao acordo. Não cria outro lançamento. */
export async function linkExistingRevenue(
  agreementId: number,
  tenantId: string,
  input: LinkExistingRevenueInput,
  actorId: number,
): Promise<AgreementInstallmentDTO> {
  const agreement = await prisma.agreement.findFirst({
    where: { id: agreementId, tenantId },
    include: {
      installments: { select: { installmentNumber: true } },
    },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);

  const entry = await prisma.financialEntry.findFirst({
    where: { id: input.financialEntryId, tenantId },
    include: { agreementInstallment: { select: { id: true } } },
  });
  if (!entry) throw new AgreementError("Lançamento não encontrado", 404);
  if (entry.type !== "receita") {
    throw new AgreementError("Só uma receita pode ser vinculada a um acordo.");
  }
  if (entry.canceledAt) {
    throw new AgreementError(
      "Lançamento cancelado não entra em acordo. Reabra ou use outro lançamento.",
      409,
    );
  }
  if (entry.agreementInstallment) {
    throw new AgreementError("Este lançamento já é parcela de um acordo.", 409);
  }
  if (entry.partnerLawyerId || entry.partnerPayoutInstallmentId) {
    throw new AgreementError(
      "Repasse a parceiro não vira parcela de acordo.",
      409,
    );
  }
  if (entry.installmentTotal > 1) {
    throw new AgreementError(
      "Lançamento de um título parcelado não pode ser vinculado sozinho. Use uma receita avulsa.",
      409,
    );
  }
  if (entry.clientId !== agreement.clientId) {
    throw new AgreementError(
      "A receita precisa ser do mesmo cliente do acordo.",
      409,
    );
  }
  if (
    entry.processId &&
    agreement.processId &&
    entry.processId !== agreement.processId
  ) {
    throw new AgreementError(
      "A receita está em outro processo, diferente do acordo.",
      409,
    );
  }

  const finalAmount = decimalToNumber(entry.amount);
  const feeAmount = input.feeAmount ?? finalAmount;
  const succumbencyFeeAmount = input.succumbencyFeeAmount ?? 0;
  assertFeeWithinInstallment(feeAmount, finalAmount, input.feeOverrideReason);
  const clientAmount = installmentClientAmount(finalAmount, feeAmount);
  const installmentNumber =
    agreement.installments.reduce(
      (max, item) => Math.max(max, item.installmentNumber),
      0,
    ) + 1;

  const installment = await prisma.$transaction(async (tx) => {
    const created = await tx.agreementInstallment.create({
      data: {
        agreementId,
        financialEntryId: entry.id,
        installmentNumber,
        baseAmount: finalAmount,
        adjustmentAmount: 0,
        discountAmount: 0,
        isCustomized: false,
        feeAmount,
        succumbencyFeeAmount,
        feeOverrideReason:
          feeAmount > finalAmount + 0.005
            ? (input.feeOverrideReason ?? null)
            : null,
      },
    });
    await syncClientCaseReceipt(tx, {
      sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
      sourceId: created.id,
      agreementInstallmentId: created.id,
      clientId: agreement.clientId,
      processId: agreement.processId,
      clientAmount,
      dueDate: entry.dueDate,
      paidAt: entry.paidAt,
      canceledAt: null,
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "UPDATE",
        entityType: "Agreement",
        entityId: agreementId,
        changes: {
          linkedFinancialEntryId: entry.id,
          installmentNumber,
          feeAmount,
          succumbencyFeeAmount,
        } as Prisma.InputJsonValue,
      },
      tx,
    );
    return tx.agreementInstallment.findUniqueOrThrow({
      where: { id: created.id },
      include: installmentInclude,
    });
  });

  return toInstallmentDTO(installment);
}

export async function deleteAgreement(
  id: number,
  tenantId: string | null,
  actorId: number,
): Promise<void> {
  const agreement = await prisma.agreement.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: {
      installments: {
        include: {
          financialEntry: {
            select: {
              id: true,
              paidAt: true,
              canceledAt: true,
              canceledPaidAt: true,
            },
          },
          _count: { select: { partnerPayouts: true } },
        },
      },
    },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);

  // Acordo com todas as parcelas canceladas pode ser apagado de verdade:
  // o histórico não precisa ficar. Qualquer parcela ainda viva (aberta ou
  // recebida) bloqueia, inclusive baixa preservada no cancelamento parcial
  // e repasse ao parceiro.
  const allCanceled =
    agreement.installments.length > 0 &&
    agreement.installments.every((item) => item.financialEntry.canceledAt);
  if (!allCanceled) {
    const hasPaidInstallment = agreement.installments.some(
      (item) =>
        item.financialEntry.paidAt ||
        item.financialEntry.canceledPaidAt ||
        item._count.partnerPayouts > 0,
    );
    if (hasPaidInstallment) {
      throw new AgreementError(
        'Este acordo tem parcelas recebidas — use "Cancelar acordo" para preservar o histórico financeiro, em vez de excluir.',
        409,
      );
    }
  }

  const entryIds = agreement.installments.map((item) => item.financialEntryId);
  const installmentIds = agreement.installments.map((item) => item.id);

  await prisma.$transaction(async (tx) => {
    await recordAudit(
      {
        actorId,
        action: "DELETE",
        entityType: "Agreement",
        entityId: id,
        changes: { entryIds },
      },
      tx,
    );
    if (allCanceled && installmentIds.length > 0) {
      // Repasse aponta para a parcela com onDelete Restrict — sai antes.
      await tx.financialEntry.deleteMany({
        where: { partnerPayoutInstallmentId: { in: installmentIds } },
      });
    }
    await tx.agreementInstallment.deleteMany({ where: { agreementId: id } });
    // BUG-006: delete condicional + comparação de contagem — fecha a janela
    // de corrida entre a leitura acima e aqui. Acordo ainda vivo: só apaga
    // lançamento sem baixa. Acordo todo cancelado: só apaga o que continua
    // cancelado (uma reabertura concorrente aborta a transação).
    const { count: deletedCount } = await tx.financialEntry.deleteMany({
      where: allCanceled
        ? { id: { in: entryIds }, canceledAt: { not: null } }
        : { id: { in: entryIds }, paidAt: null, canceledPaidAt: null },
    });
    if (deletedCount < entryIds.length) {
      throw new AgreementError(
        allCanceled
          ? "O acordo mudou durante a exclusão. Atualize e tente de novo."
          : 'Este acordo tem parcelas recebidas — use "Cancelar acordo" para preservar o histórico financeiro, em vez de excluir.',
        409,
      );
    }
    await tx.agreement.delete({ where: { id } });
  });
}

/** Cancela o acordo sem apagar nada: parcelas futuras/pendentes (ainda não
 * recebidas) são marcadas como canceladas no Financeiro; parcelas já pagas
 * são preservadas intactas. Sempre exige motivo — fica registrado no
 * lançamento (`cancelReason`) e no AuditLog (ator + data). */
export async function cancelAgreement(
  id: number,
  tenantId: string,
  reason: string,
  actorId: number,
): Promise<AgreementDTO> {
  const agreement = await prisma.agreement.findFirst({
    where: { id, tenantId },
    include: { installments: { include: { financialEntry: true } } },
  });
  if (!agreement) throw new AgreementError("Acordo não encontrado", 404);

  const toCancel = agreement.installments.filter(
    (item) => !item.financialEntry.paidAt && !item.financialEntry.canceledAt,
  );

  await prisma.$transaction(async (tx) => {
    if (toCancel.length > 0) {
      const canceledAt = new Date();
      await tx.financialEntry.updateMany({
        where: { id: { in: toCancel.map((item) => item.financialEntryId) } },
        data: { canceledAt, cancelReason: reason, canceledById: actorId },
      });
      // Espelha o cancelamento no recebimento do cliente (se houver) — nunca
      // deixa um repasse "vivo" para uma parcela cancelada.
      await tx.clientCaseReceipt.updateMany({
        where: {
          sourceType: CLIENT_CASE_RECEIPT_SOURCE.AGREEMENT_INSTALLMENT,
          sourceId: { in: toCancel.map((item) => item.id) },
        },
        data: { canceledAt },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "CANCEL",
        entityType: "Agreement",
        entityId: id,
        changes: {
          reason,
          canceledInstallments: toCancel.length,
          preservedPaidInstallments:
            agreement.installments.length - toCancel.length,
        },
      },
      tx,
    );
  });

  const result = await getAgreement(id, tenantId);
  if (!result) throw new AgreementError("Acordo não encontrado", 404);
  return result;
}
