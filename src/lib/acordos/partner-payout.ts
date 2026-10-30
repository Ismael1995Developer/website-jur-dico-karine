/**
 * Baixa do repasse ao advogado parceiro NA PARCELA do acordo.
 *
 * A parte do parceiro já é deduzida da receita do escritório
 * (`officeNetRevenueAmount`). O repasse é a BAIXA dessa parte: um
 * FinancialEntry de despesa já pago, ligado ao vínculo do parceiro
 * (`partnerLawyerId`) e à parcela (`partnerPayoutInstallmentId`). Por ter
 * `partnerLawyerId` de participação percentual, ele fica fora das despesas
 * operacionais (`nonPartnerPayoutExpenseWhere`) — a saída não é contada duas
 * vezes, que era o erro dos repasses lançados como despesa avulsa.
 *
 * Só sobre parcela recebida. Acima do devido só com aboveDue e motivo.
 * Pago por fora (paidOutside + motivo) quita o parceiro sem entrar no caixa.
 * O parceiro continua sendo o do processo — não é gravado na parcela. A
 * parcela fica travada
 * (FOR UPDATE) durante a gravação: dois repasses simultâneos não passam do
 * devido.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { parseBrazilDate } from "./status";
import { assertConfirmed } from "@/lib/financeiro/confirmations";
import { dateRangeWarnings } from "@/lib/financeiro/date-guards";
import {
  paidFraction,
  PERCENTAGE_PARTICIPATION_TYPES,
} from "@/lib/financeiro/office-revenue";
import { partnerDueOnInstallment } from "@/lib/parceiros/agreement-share";
import type { InstallmentPartnerPayoutInput } from "./validation";

export class PartnerPayoutError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface InstallmentPartnerPayoutResult {
  entryId: number;
  amount: number;
  /** Quanto ainda resta repassar a este parceiro nesta parcela. */
  remainingDue: number;
  /** O parceiro é regra do processo, não da parcela. */
  partnerSource: "processo";
}

const round = (value: number) => Math.round(value * 100) / 100;

async function lockInstallment(
  tx: Prisma.TransactionClient,
  installmentId: number,
  tenantId: string,
  agreementId?: number,
): Promise<void> {
  const agreementFilter =
    agreementId === undefined
      ? Prisma.empty
      : Prisma.sql`AND ai."agreementId" = ${agreementId}`;
  const locked = await tx.$queryRaw<{ id: number }[]>`
    SELECT ai."id" FROM "AgreementInstallment" ai
    JOIN "Agreement" a ON a."id" = ai."agreementId"
    WHERE ai."id" = ${installmentId} ${agreementFilter}
      AND a."tenantId" = ${tenantId}
    FOR UPDATE OF ai`;
  if (locked.length === 0)
    throw new PartnerPayoutError("Parcela não encontrada", 404);
}

function loadInstallment(tx: Prisma.TransactionClient, installmentId: number) {
  return tx.agreementInstallment.findUniqueOrThrow({
    where: { id: installmentId },
    include: {
      financialEntry: true,
      partnerPayouts: {
        where: { canceledAt: null, paidAt: { not: null } },
        select: {
          id: true,
          partnerLawyerId: true,
          amount: true,
          paidAmount: true,
          aboveDue: true,
        },
      },
      agreement: {
        select: {
          agreementNumber: true,
          clientId: true,
          processId: true,
          process: {
            select: {
              partnerLawyers: {
                select: {
                  id: true,
                  participationType: true,
                  percentage: true,
                  includeSuccumbency: true,
                  lawyer: { select: { name: true } },
                },
                orderBy: { createdAt: "asc" },
              },
            },
          },
        },
      },
    },
  });
}

type LoadedInstallment = Awaited<ReturnType<typeof loadInstallment>>;

/** Total já repassado (baixado, não cancelado) a um vínculo de parceiro;
 * `excludeEntryId` = o próprio repasse em edição (não conta contra si). */
function paidOutTo(
  row: LoadedInstallment,
  partnerLawyerId: number,
  excludeEntryId?: number,
  options?: { excludeAboveDue?: boolean },
): number {
  return row.partnerPayouts
    .filter(
      (payout) =>
        payout.partnerLawyerId === partnerLawyerId &&
        (excludeEntryId === undefined || payout.id !== excludeEntryId) &&
        !(options?.excludeAboveDue && payout.aboveDue),
    )
    .reduce(
      (sum, payout) =>
        sum +
        (decimalToNumberOrNull(payout.paidAmount) ??
          decimalToNumber(payout.amount)),
      0,
    );
}

/** Parte do parceiro sobre o que a parcela tem RECEBIDO agora (0 se não
 * recebida ou cancelada). */
function receivedShare(row: LoadedInstallment, partnerIndex: number): number {
  const partners = row.agreement.process?.partnerLawyers ?? [];
  const entry = row.financialEntry;
  return partnerDueOnInstallment({
    feeAmount: decimalToNumber(row.feeAmount),
    succumbencyFeeAmount: decimalToNumber(row.succumbencyFeeAmount),
    partners: partners.map((p) => ({
      participationType: p.participationType,
      percentage: decimalToNumberOrNull(p.percentage),
      includeSuccumbency: p.includeSuccumbency,
    })),
    partnerIndex,
    receivedFraction:
      entry.paidAt && !entry.canceledAt ? paidFraction(entry) : 0,
    alreadyPaid: 0,
  });
}

/** Parte do parceiro sobre o recebido menos o já repassado a ele. */
function dueForPartner(
  row: LoadedInstallment,
  partnerIndex: number,
  excludeEntryId?: number,
): number {
  const partner = (row.agreement.process?.partnerLawyers ?? [])[partnerIndex];
  return Math.max(
    0,
    round(
      receivedShare(row, partnerIndex) -
        paidOutTo(row, partner.id, excludeEntryId),
    ),
  );
}

export async function createInstallmentPartnerPayout(params: {
  agreementId: number;
  installmentId: number;
  tenantId: string;
  input: InstallmentPartnerPayoutInput;
  actorId: number;
  now?: Date;
}): Promise<InstallmentPartnerPayoutResult> {
  const { agreementId, installmentId, tenantId, input, actorId } = params;

  assertConfirmed(
    dateRangeWarnings({ paidAt: input.paidAt }, params.now),
    input.confirm,
  );

  return prisma.$transaction(async (tx) => {
    await lockInstallment(tx, installmentId, tenantId, agreementId);
    const row = await loadInstallment(tx, installmentId);

    const entry = row.financialEntry;
    if (entry.canceledAt)
      throw new PartnerPayoutError("Parcela cancelada não gera repasse.", 409);
    if (!entry.paidAt)
      throw new PartnerPayoutError(
        "Registre primeiro o recebimento da parcela — o repasse é sobre o que foi recebido.",
        409,
      );

    const partners = row.agreement.process?.partnerLawyers ?? [];
    const partnerIndex = partners.findIndex((p) => p.id === input.partnerId);
    if (partnerIndex < 0)
      throw new PartnerPayoutError(
        "Este parceiro não está vinculado ao processo do acordo.",
        404,
      );
    const partner = partners[partnerIndex];
    if (
      !(PERCENTAGE_PARTICIPATION_TYPES as readonly string[]).includes(
        partner.participationType,
      )
    )
      throw new PartnerPayoutError(
        "Participação de valor fixo é do processo inteiro — registre o repasse pela aba Parceiros do processo.",
        409,
      );

    const due = dueForPartner(row, partnerIndex);
    if (due <= 0)
      throw new PartnerPayoutError(
        "A parte deste parceiro nesta parcela já foi repassada.",
        409,
      );
    const amount = round(input.amount ?? due);
    const aboveDue = input.aboveDue === true;
    if (amount > due + 0.005 && !aboveDue) {
      throw new PartnerPayoutError(
        `O repasse (${amount.toFixed(2)}) passa do devido ao parceiro nesta parcela (${due.toFixed(2)}). Para aceitar, marque aboveDue e informe aboveDueReason.`,
      );
    }
    if (aboveDue && amount <= due + 0.005) {
      throw new PartnerPayoutError(
        "O repasse não passa do devido — não marque aboveDue.",
      );
    }
    if (aboveDue && !input.aboveDueReason?.trim()) {
      throw new PartnerPayoutError(
        "Informe o motivo do repasse acima do devido.",
      );
    }
    if (input.paidOutside === true && !input.paidOutsideReason?.trim()) {
      throw new PartnerPayoutError(
        "Informe o motivo do repasse pago por fora.",
      );
    }

    const paidAt = parseBrazilDate(input.paidAt);
    const total = await tx.agreementInstallment.count({
      where: { agreementId },
    });
    const created = await tx.financialEntry.create({
      data: {
        tenantId,
        type: "despesa",
        description: `Repasse — ${partner.lawyer.name} — Acordo ${row.agreement.agreementNumber} — parcela ${row.installmentNumber}/${total}`,
        amount,
        dueDate: paidAt,
        paidAt,
        paidAmount: amount,
        category: "outros",
        paymentMethod: input.paymentMethod ?? null,
        notes: input.notes ?? null,
        clientId: row.agreement.clientId,
        processId: row.agreement.processId,
        partnerLawyerId: partner.id,
        partnerPayoutInstallmentId: row.id,
        aboveDue,
        aboveDueReason: aboveDue ? (input.aboveDueReason ?? null) : null,
        paidOutside: input.paidOutside === true,
        paidOutsideReason:
          input.paidOutside === true ? (input.paidOutsideReason ?? null) : null,
        createdById: actorId,
      },
      select: { id: true },
    });

    await recordAudit(
      {
        actorId,
        tenantId,
        action: "PARTNER_PAYOUT",
        entityType: "AgreementInstallment",
        entityId: row.id,
        changes: {
          financialEntryId: created.id,
          partnerLawyerId: partner.id,
          amount,
          dueBefore: due,
          paidAt: input.paidAt,
          aboveDue,
          paidOutside: input.paidOutside === true,
          partnerSource: "processo",
        } as Prisma.InputJsonValue,
      },
      tx,
    );

    return {
      entryId: created.id,
      amount,
      remainingDue: round(Math.max(0, due - amount)),
      partnerSource: "processo",
    };
  });
}

type Money = Prisma.Decimal | number;

/** O que o repasse efetivamente tira do devido: o valor pago enquanto
 * estiver baixado e não cancelado; zero caso contrário. */
function effectivePayout(entry: {
  amount: Money;
  paidAmount: Money | null;
  paidAt: Date | null;
  canceledAt: Date | null;
}): number {
  if (!entry.paidAt || entry.canceledAt) return 0;
  return (
    decimalToNumberOrNull(entry.paidAmount) ?? decimalToNumber(entry.amount)
  );
}

/**
 * Edição de um repasse pelo Financeiro (valor, valor pago, nova baixa ou
 * reabertura de cancelado): o valor resultante nunca passa da parte devida
 * ao parceiro na parcela — a mesma regra da criação, com a parcela travada
 * e descontando os OUTROS repasses dele. Chamar na transação da edição,
 * DEPOIS de gravar (um erro desfaz a edição).
 */
export async function assertPayoutEditWithinDue(
  tx: Prisma.TransactionClient,
  tenantId: string,
  payout: {
    id: number;
    partnerPayoutInstallmentId: number;
    partnerLawyerId: number | null;
    amount: Money;
    paidAmount: Money | null;
    paidAt: Date | null;
    canceledAt: Date | null;
    aboveDue?: boolean;
  },
): Promise<void> {
  const value = round(effectivePayout(payout));
  if (value <= 0 || payout.aboveDue) return;

  await lockInstallment(tx, payout.partnerPayoutInstallmentId, tenantId);
  const row = await loadInstallment(tx, payout.partnerPayoutInstallmentId);
  const entry = row.financialEntry;
  if (!entry.paidAt || entry.canceledAt)
    throw new PartnerPayoutError(
      "A parcela deste repasse não está recebida — o repasse só pode ser baixado sobre parcela recebida.",
      409,
    );

  const partners = row.agreement.process?.partnerLawyers ?? [];
  const partnerIndex = partners.findIndex(
    (p) => p.id === payout.partnerLawyerId,
  );
  if (partnerIndex < 0)
    throw new PartnerPayoutError(
      "O parceiro deste repasse não está mais vinculado ao processo do acordo — o valor não pode ser alterado.",
      409,
    );

  const due = dueForPartner(row, partnerIndex, payout.id);
  if (value > due + 0.005)
    throw new PartnerPayoutError(
      `O repasse (${value.toFixed(2)}) passa do devido ao parceiro nesta parcela (${due.toFixed(2)}).`,
    );
}

/**
 * Mudança na PARCELA (reabrir, reduzir o valor pago, cancelar, mudar valor
 * ou honorário) nunca deixa os repasses já baixados acima da parte devida
 * a cada parceiro sobre o que ficou recebido. Se deixar: 409 pedindo o
 * estorno do repasse antes. Chamar na transação da edição, DEPOIS de gravar.
 * Repasse de parceiro que já saiu do processo não entra na conta (não há
 * parte a calcular — e não é esta edição que o torna indevido).
 */
export async function assertInstallmentPayoutsWithinDue(
  tx: Prisma.TransactionClient,
  tenantId: string,
  installmentId: number,
): Promise<void> {
  const active = await tx.financialEntry.count({
    where: {
      partnerPayoutInstallmentId: installmentId,
      canceledAt: null,
      paidAt: { not: null },
    },
  });
  if (active === 0) return;

  await lockInstallment(tx, installmentId, tenantId);
  const row = await loadInstallment(tx, installmentId);
  const partners = row.agreement.process?.partnerLawyers ?? [];
  partners.forEach((partner, index) => {
    const paidOut = round(
      paidOutTo(row, partner.id, undefined, { excludeAboveDue: true }),
    );
    if (paidOut <= 0) return;
    const share = receivedShare(row, index);
    if (paidOut > share + 0.005)
      throw new PartnerPayoutError(
        `Esta alteração deixa o repasse a ${partner.lawyer.name} (R$ ${paidOut.toFixed(2)}) acima do devido na parcela (R$ ${share.toFixed(2)}). Estorne (cancele) o repasse no Financeiro antes de reabrir ou reduzir o recebimento.`,
        409,
      );
  });
}
