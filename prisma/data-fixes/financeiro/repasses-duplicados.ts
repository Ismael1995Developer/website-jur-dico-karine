/**
 * Item 1 — repasse a parceiro lançado como despesa avulsa (desconto duplo).
 *
 * A parte do parceiro já sai da receita do acordo; uma despesa avulsa
 * "Repasse Juliano…" desconta de novo. A correção é transformar a despesa
 * na BAIXA do repasse da parcela: grava `partnerLawyerId` (vínculo do
 * parceiro no processo) e `partnerPayoutInstallmentId`. O valor, a data e o
 * pagamento NÃO mudam — só deixa de contar como despesa operacional.
 *
 * Dry-run: lista despesas que citam um parceiro e as parcelas candidatas.
 *   npx tsx prisma/data-fixes/financeiro/repasses-duplicados.ts --tenant=<id>
 *
 * Aplicar (pares despesa:parcela revisados no dry-run):
 *   npx tsx prisma/data-fixes/financeiro/repasses-duplicados.ts --tenant=<id> \
 *     --apply --link=101:55,102:56
 */

import { matchPartnerNames } from "@/lib/financeiro/partner-match";
import { partnerDueOnInstallment } from "@/lib/parceiros/agreement-share";
import {
  dataFixAudit,
  day,
  money,
  prisma,
  runScript,
  tenantWhere,
} from "./_shared";

const SCRIPT = "repasses-duplicados";
const PERCENTAGE_TYPES = [
  "percentual_contratual",
  "percentual_sucumbencia",
  "percentual_ambos",
];

function parseLinks(raw: string | null): [number, number][] {
  return (raw ?? "")
    .split(",")
    .map((pair) => pair.split(":").map(Number))
    .filter(
      (pair): pair is [number, number] =>
        pair.length === 2 && pair.every((n) => Number.isInteger(n) && n > 0),
    );
}

async function loadInstallment(installmentId: number) {
  return prisma.agreementInstallment.findUniqueOrThrow({
    where: { id: installmentId },
    include: {
      financialEntry: true,
      partnerPayouts: {
        where: { canceledAt: null, paidAt: { not: null } },
        select: { partnerLawyerId: true, amount: true, paidAmount: true },
      },
      agreement: {
        select: {
          tenantId: true,
          clientId: true,
          agreementNumber: true,
          process: {
            select: {
              partnerLawyers: {
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  lawyerId: true,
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
  });
}

runScript("Repasses lançados como despesa avulsa", async (args) => {
  const lawyers = await prisma.lawyer.findMany({
    where: { ...tenantWhere(args) },
    select: { id: true, name: true },
  });
  const expenses = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      type: "despesa",
      canceledAt: null,
      partnerLawyerId: null,
      partnerPayoutInstallmentId: null,
    },
    select: {
      id: true,
      tenantId: true,
      description: true,
      notes: true,
      amount: true,
      paidAt: true,
      paidAmount: true,
      clientId: true,
      processId: true,
    },
    orderBy: { id: "asc" },
  });

  const suspects = expenses
    .map((entry) => ({
      entry,
      partners: matchPartnerNames([entry.description, entry.notes], lawyers),
    }))
    .filter((item) => item.partners.length > 0);

  console.log(`Despesas que citam parceiro: ${suspects.length}`);
  let total = 0;
  for (const { entry, partners } of suspects) {
    total += money(entry.paidAmount ?? entry.amount) ?? 0;
    console.log(
      `\n#${entry.id} "${entry.description}" R$ ${money(entry.amount)} pago=${day(entry.paidAt)} cliente=${entry.clientId ?? "-"} processo=${entry.processId ?? "-"} parceiro(s)=${partners.map((p) => p.name).join(", ")}`,
    );
    const candidates = await prisma.agreementInstallment.findMany({
      where: {
        financialEntry: { paidAt: { not: null }, canceledAt: null },
        agreement: {
          ...tenantWhere(args),
          ...(entry.clientId ? { clientId: entry.clientId } : {}),
          process: {
            partnerLawyers: {
              some: { lawyerId: { in: partners.map((p) => p.id) } },
            },
          },
        },
      },
      select: {
        id: true,
        installmentNumber: true,
        agreement: { select: { agreementNumber: true } },
        financialEntry: { select: { paidAt: true, amount: true } },
      },
      orderBy: { id: "asc" },
      take: 10,
    });
    for (const candidate of candidates) {
      console.log(
        `   candidata: parcela ${candidate.id} (acordo ${candidate.agreement.agreementNumber}, nº ${candidate.installmentNumber}, R$ ${money(candidate.financialEntry.amount)}, recebida ${day(candidate.financialEntry.paidAt)})`,
      );
    }
    if (candidates.length === 0)
      console.log(
        "   nenhuma parcela recebida com esse parceiro — revisar à mão",
      );
  }
  console.log(`\nTotal citado: R$ ${total.toFixed(2)}`);

  if (!args.apply) return;
  const links = parseLinks(args.get("link"));
  if (links.length === 0)
    throw new Error("--apply exige --link=despesa:parcela[,despesa:parcela]");

  for (const [entryId, installmentId] of links) {
    const suspect = suspects.find((item) => item.entry.id === entryId);
    if (!suspect) throw new Error(`Despesa ${entryId} não está no dry-run.`);
    const installment = await loadInstallment(installmentId);
    if (installment.agreement.tenantId !== suspect.entry.tenantId)
      throw new Error(`Parcela ${installmentId} é de outro tenant.`);
    const partners = installment.agreement.process?.partnerLawyers ?? [];
    const index = partners.findIndex(
      (link) =>
        suspect.partners.some((p) => p.id === link.lawyerId) &&
        PERCENTAGE_TYPES.includes(link.participationType),
    );
    if (index < 0)
      throw new Error(
        `Parcela ${installmentId}: parceiro citado não tem participação percentual no processo.`,
      );
    const link = partners[index];
    const amount = money(installment.financialEntry.amount) ?? 0;
    const paid = money(installment.financialEntry.paidAmount);
    const alreadyPaid = installment.partnerPayouts
      .filter((payout) => payout.partnerLawyerId === link.id)
      .reduce(
        (sum, payout) => sum + (money(payout.paidAmount ?? payout.amount) ?? 0),
        0,
      );
    const due = partnerDueOnInstallment({
      feeAmount: money(installment.feeAmount) ?? 0,
      succumbencyFeeAmount: money(installment.succumbencyFeeAmount) ?? 0,
      partners: partners.map((p) => ({
        participationType: p.participationType,
        percentage: money(p.percentage),
        includeSuccumbency: p.includeSuccumbency,
      })),
      partnerIndex: index,
      receivedFraction:
        paid == null || amount <= 0 ? 1 : Math.min(1, paid / amount),
      alreadyPaid,
    });
    const value = money(suspect.entry.paidAmount ?? suspect.entry.amount) ?? 0;
    if (value > due + 0.005)
      throw new Error(
        `Despesa ${entryId} (R$ ${value}) passa do devido ao parceiro na parcela ${installmentId} (R$ ${due}). Nada gravado.`,
      );

    await prisma.$transaction(async (tx) => {
      await tx.financialEntry.update({
        where: { id: entryId },
        data: {
          partnerLawyerId: link.id,
          partnerPayoutInstallmentId: installmentId,
        },
      });
      await dataFixAudit(tx, {
        tenantId: suspect.entry.tenantId,
        entityType: "FinancialEntry",
        entityId: entryId,
        script: SCRIPT,
        before: { partnerLawyerId: null, partnerPayoutInstallmentId: null },
        after: {
          partnerLawyerId: link.id,
          partnerPayoutInstallmentId: installmentId,
        },
      });
    });
    console.log(
      `OK: despesa ${entryId} virou repasse da parcela ${installmentId}.`,
    );
  }
});
