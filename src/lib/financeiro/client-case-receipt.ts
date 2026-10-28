/**
 * Sincronização do recebimento do CLIENTE (ERP) — camada central usada pelo
 * módulo de Acordos (e, no futuro, por qualquer outra origem que precise
 * repassar valor ao cliente sem contá-lo como receita do escritório).
 *
 * Nunca cria FinancialEntry: ClientCaseReceipt é um livro-razão à parte,
 * fora do Financeiro, por isso nunca é somado como receita em nenhum
 * relatório do escritório. Idempotente por natureza — upsert por
 * (sourceType, sourceId): salvar a mesma origem várias vezes atualiza o
 * mesmo registro, nunca duplica.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/money";
import {
  computeAgreementStatus,
  type AgreementStatus,
} from "@/lib/acordos/status";

export const CLIENT_CASE_RECEIPT_SOURCE = {
  AGREEMENT_INSTALLMENT: "AGREEMENT_INSTALLMENT",
} as const;

export type ClientCaseReceiptSourceType =
  (typeof CLIENT_CASE_RECEIPT_SOURCE)[keyof typeof CLIENT_CASE_RECEIPT_SOURCE];

export interface SyncClientCaseReceiptInput {
  sourceType: ClientCaseReceiptSourceType;
  sourceId: number;
  agreementInstallmentId: number | null;
  clientId: number;
  processId: number | null;
  /** Valor destinado ao cliente. <= 0 remove o recebimento (nada a repassar). */
  clientAmount: number;
  dueDate: Date;
  paidAt: Date | null;
  canceledAt: Date | null;
}

/** Cria/atualiza/remove o recebimento do cliente para uma origem financeira.
 * Deve sempre rodar dentro da MESMA transação que altera a origem (parcela
 * de acordo), para nunca ficar dessincronizado com um cancelamento/edição. */
export async function syncClientCaseReceipt(
  tx: Prisma.TransactionClient,
  input: SyncClientCaseReceiptInput,
): Promise<void> {
  const { sourceType, sourceId } = input;

  if (input.clientAmount <= 0) {
    await tx.clientCaseReceipt.deleteMany({ where: { sourceType, sourceId } });
    return;
  }

  await tx.clientCaseReceipt.upsert({
    where: { sourceType_sourceId: { sourceType, sourceId } },
    create: {
      clientId: input.clientId,
      processId: input.processId,
      sourceType,
      sourceId,
      agreementInstallmentId: input.agreementInstallmentId,
      amount: input.clientAmount,
      dueDate: input.dueDate,
      paidAt: input.paidAt,
      canceledAt: input.canceledAt,
    },
    update: {
      clientId: input.clientId,
      processId: input.processId,
      amount: input.clientAmount,
      dueDate: input.dueDate,
      paidAt: input.paidAt,
      canceledAt: input.canceledAt,
    },
  });
}

export interface ClientCaseReceiptDTO {
  id: number;
  sourceType: ClientCaseReceiptSourceType;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  canceledAt: string | null;
  status: AgreementStatus;
  processId: number | null;
  processNumber: string | null;
  agreementId: number | null;
  agreementNumber: string | null;
}

export interface ClientFinancialSummary {
  /** Recebido (status "pago") vinculado a um processo — Épico 07.1. */
  receivedFromProcesses: number;
  /** Recebido (status "pago") de acordos sem processo vinculado. */
  receivedFromAgreements: number;
  totalReceived: number;
  receipts: ClientCaseReceiptDTO[];
}

/** "RESULTADO FINANCEIRO DO CLIENTE" (Épico 07.1) — nunca conta receita do
 * escritório: cada linha vem de ClientCaseReceipt (parte da parcela que não
 * é honorário/sucumbência). Um acordo vinculado a um processo é contado
 * UMA vez só (via a própria origem, o acordo) — nunca duas, mesmo quando o
 * processo também existe (Épico 07.2 / Cenário A). */
export async function getClientFinancialSummary(
  clientId: number,
  tenantId: string,
): Promise<ClientFinancialSummary> {
  // O recebimento não tem tenantId próprio: o isolamento vem do cliente.
  // Cliente de outro escritório devolve lista vazia, nunca os dados dele.
  const rows = await prisma.clientCaseReceipt.findMany({
    where: { clientId, client: { tenantId } },
    include: {
      process: { select: { processNumber: true } },
      agreementInstallment: {
        select: {
          agreementId: true,
          agreement: { select: { agreementNumber: true } },
        },
      },
    },
    orderBy: { dueDate: "desc" },
  });

  let receivedFromProcesses = 0;
  let receivedFromAgreements = 0;
  const receipts = rows.map((row) => {
    const amount = decimalToNumber(row.amount);
    const status = computeAgreementStatus(
      row.dueDate,
      row.paidAt,
      row.canceledAt,
    );
    if (status === "pago") {
      if (row.processId) receivedFromProcesses += amount;
      else receivedFromAgreements += amount;
    }
    return {
      id: row.id,
      sourceType: row.sourceType as ClientCaseReceiptSourceType,
      amount,
      dueDate: row.dueDate.toISOString(),
      paidAt: row.paidAt?.toISOString() ?? null,
      canceledAt: row.canceledAt?.toISOString() ?? null,
      status,
      processId: row.processId,
      processNumber: row.process?.processNumber ?? null,
      agreementId: row.agreementInstallment?.agreementId ?? null,
      agreementNumber:
        row.agreementInstallment?.agreement.agreementNumber ?? null,
    };
  });

  return {
    receivedFromProcesses,
    receivedFromAgreements,
    totalReceived: receivedFromProcesses + receivedFromAgreements,
    receipts,
  };
}
