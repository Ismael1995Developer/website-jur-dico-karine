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
 * Só sobre parcela recebida e nunca acima do que é devido (parte do
 * parceiro x fração recebida - já repassado). A parcela fica travada
 * (FOR UPDATE) durante a gravação: dois repasses simultâneos não passam do
 * devido.
 */

import type { Prisma } from "@prisma/client";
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
}

const round = (value: number) => Math.round(value * 100) / 100;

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
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT ai."id" FROM "AgreementInstallment" ai
      JOIN "Agreement" a ON a."id" = ai."agreementId"
      WHERE ai."id" = ${installmentId} AND ai."agreementId" = ${agreementId}
        AND a."tenantId" = ${tenantId}
      FOR UPDATE OF ai`;
    if (locked.length === 0)
      throw new PartnerPayoutError("Parcela não encontrada", 404);

    const row = await tx.agreementInstallment.findUniqueOrThrow({
      where: { id: installmentId },
      include: {
        financialEntry: true,
        partnerPayouts: {
          where: { canceledAt: null, paidAt: { not: null } },
          select: { partnerLawyerId: true, amount: true, paidAmount: true },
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

    const alreadyPaid = row.partnerPayouts
      .filter((payout) => payout.partnerLawyerId === partner.id)
      .reduce(
        (sum, payout) =>
          sum +
          (decimalToNumberOrNull(payout.paidAmount) ??
            decimalToNumber(payout.amount)),
        0,
      );
    const due = partnerDueOnInstallment({
      feeAmount: decimalToNumber(row.feeAmount),
      succumbencyFeeAmount: decimalToNumber(row.succumbencyFeeAmount),
      partners: partners.map((p) => ({
        participationType: p.participationType,
        percentage: decimalToNumberOrNull(p.percentage),
        includeSuccumbency: p.includeSuccumbency,
      })),
      partnerIndex,
      receivedFraction: paidFraction(entry),
      alreadyPaid,
    });
    if (due <= 0)
      throw new PartnerPayoutError(
        "A parte deste parceiro nesta parcela já foi repassada.",
        409,
      );
    const amount = round(input.amount ?? due);
    if (amount > due + 0.005)
      throw new PartnerPayoutError(
        `O repasse (${amount.toFixed(2)}) passa do devido ao parceiro nesta parcela (${due.toFixed(2)}).`,
      );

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
        } as Prisma.InputJsonValue,
      },
      tx,
    );

    return { entryId: created.id, amount, remainingDue: round(due - amount) };
  });
}
