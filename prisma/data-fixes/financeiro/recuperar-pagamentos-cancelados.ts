/**
 * Item 7 — recupera a baixa apagada por cancelamentos ANTIGOS.
 *
 * Antes desta correção, cancelar zerava `paidAt`/`paidAmount`. O AuditLog
 * guardou o suficiente para reconstruir:
 * - FinancialEntry: o último `PAY` antes do `CANCEL` (`changes.paidAt`,
 *   `changes.paidAmount`);
 * - AgreementInstallment: `CANCEL` com `changes.before.paidAt` (o valor vem
 *   do último `PAY` da parcela ou, sem ele, do valor da parcela).
 *
 * Aplicar grava SÓ `canceledPaidAt`/`canceledPaidAmount`: o lançamento
 * continua cancelado e fora de todo agregado de recebido.
 *
 *   npx tsx prisma/data-fixes/financeiro/recuperar-pagamentos-cancelados.ts --tenant=<id>
 *   ... --apply --entries=<financialEntryIds>
 */

import type { Prisma } from "@prisma/client";
import {
  dataFixAudit,
  day,
  money,
  prisma,
  requireIds,
  runScript,
  tenantWhere,
} from "./_shared";

const SCRIPT = "recuperar-pagamentos-cancelados";

type Json = Record<string, unknown>;
const asObject = (value: Prisma.JsonValue | null): Json =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
const toDate = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value)
    : null;
const toNumber = (value: unknown) =>
  typeof value === "number"
    ? value
    : typeof value === "string" &&
        value.trim() !== "" &&
        !Number.isNaN(Number(value))
      ? Number(value)
      : null;

interface Recovery {
  entryId: number;
  tenantId: string | null;
  description: string;
  paidAt: Date;
  paidAmount: number;
  source: string;
}

async function auditTrail(entityType: string, entityId: number) {
  return prisma.auditLog.findMany({
    where: { entityType, entityId: String(entityId) },
    orderBy: { createdAt: "asc" },
    select: { id: true, action: true, changes: true, createdAt: true },
  });
}

runScript("Pagamentos apagados por cancelamento antigo", async (args) => {
  const canceled = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      canceledAt: { not: null },
      canceledPaidAt: null,
    },
    select: {
      id: true,
      tenantId: true,
      description: true,
      amount: true,
      canceledAt: true,
      agreementInstallment: { select: { id: true } },
    },
    orderBy: { id: "asc" },
  });

  const recoveries: Recovery[] = [];
  for (const entry of canceled) {
    const installmentId = entry.agreementInstallment?.id;
    const trail = installmentId
      ? await auditTrail("AgreementInstallment", installmentId)
      : await auditTrail("FinancialEntry", entry.id);
    const cancelIndex = trail.findLastIndex((log) => log.action === "CANCEL");
    if (cancelIndex < 0) continue;
    const lastPay = trail
      .slice(0, cancelIndex)
      .findLast((log) => log.action === "PAY");
    const cancel = asObject(trail[cancelIndex].changes);
    const pay = lastPay ? asObject(lastPay.changes) : {};
    const payRequested = installmentId ? asObject(pay.requested as never) : pay;

    const paidAt = installmentId
      ? toDate(asObject(cancel.before as never).paidAt)
      : toDate(pay.paidAt);
    if (!paidAt) continue;
    const paidAmount =
      toNumber(payRequested.paidAmount) ?? money(entry.amount) ?? 0;

    recoveries.push({
      entryId: entry.id,
      tenantId: entry.tenantId,
      description: entry.description,
      paidAt,
      paidAmount,
      source: `AuditLog CANCEL #${trail[cancelIndex].id}${lastPay ? ` / PAY #${lastPay.id}` : ""}`,
    });
  }

  console.log(
    `Cancelados sem baixa preservada: ${canceled.length}; com baixa recuperável no AuditLog: ${recoveries.length}`,
  );
  for (const item of recoveries) {
    console.log(
      `  #${item.entryId} "${item.description}" pago em ${day(item.paidAt)} R$ ${item.paidAmount.toFixed(2)} (${item.source})`,
    );
  }

  if (!args.apply) return;
  for (const id of requireIds(args, "entries")) {
    const item = recoveries.find((recovery) => recovery.entryId === id);
    if (!item) throw new Error(`Lançamento ${id} não está no dry-run.`);
    await prisma.$transaction(async (tx) => {
      const updated = await tx.financialEntry.updateMany({
        where: { id, canceledAt: { not: null }, canceledPaidAt: null },
        data: {
          canceledPaidAt: item.paidAt,
          canceledPaidAmount: item.paidAmount,
        },
      });
      if (updated.count !== 1)
        throw new Error(
          `Lançamento ${id} mudou desde o dry-run — nada gravado.`,
        );
      await dataFixAudit(tx, {
        tenantId: item.tenantId,
        entityType: "FinancialEntry",
        entityId: id,
        script: SCRIPT,
        before: { canceledPaidAt: null, canceledPaidAmount: null },
        after: {
          canceledPaidAt: item.paidAt.toISOString(),
          canceledPaidAmount: item.paidAmount,
          source: item.source,
        },
      });
    });
    console.log(`OK: lançamento ${id} com baixa preservada.`);
  }
});
