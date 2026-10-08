/**
 * Item 2 — regra 40/50 com sucumbência nos cadastros existentes.
 *
 * Dry-run: advogados sem percentual padrão e vínculos (processo × parceiro)
 * fora da regra — percentual diferente do padrão do advogado ou sucumbência
 * desligada (caso Harrisson, ACD-2609-KEDAHU).
 *   npx tsx prisma/data-fixes/financeiro/parceiros-percentuais.ts --tenant=<id>
 *
 * Aplicar:
 *   --apply --juliano=<lawyerId> --defaults=<lawyerIds>
 *      grava o padrão (Juliano 40, os demais listados 50, com sucumbência)
 *      só em advogados ainda SEM padrão.
 *   --apply --links=<processPartnerLawyerIds>
 *      ajusta os vínculos listados para o padrão do advogado e liga a
 *      sucumbência. Exige que o advogado já tenha padrão.
 */

import { dataFixAudit, money, prisma, runScript, tenantWhere } from "./_shared";

const SCRIPT = "parceiros-percentuais";
const JULIANO_PERCENT = 40;
const DEFAULT_PERCENT = 50;

runScript("Percentuais de parceiros (40/50 com sucumbência)", async (args) => {
  const lawyers = await prisma.lawyer.findMany({
    where: { ...tenantWhere(args) },
    select: {
      id: true,
      tenantId: true,
      name: true,
      active: true,
      defaultPercentage: true,
      defaultIncludeSuccumbency: true,
    },
    orderBy: { name: "asc" },
  });
  console.log("Advogados parceiros:");
  for (const lawyer of lawyers) {
    console.log(
      `  #${lawyer.id} ${lawyer.name}${lawyer.active ? "" : " (inativo)"} — padrão ${money(lawyer.defaultPercentage) ?? "—"}% ${lawyer.defaultIncludeSuccumbency ? "com" : "sem"} sucumbência`,
    );
  }

  const links = await prisma.processPartnerLawyer.findMany({
    where: {
      participationType: { not: "fixo" },
      ...(args.tenantId ? { process: { tenantId: args.tenantId } } : {}),
    },
    select: {
      id: true,
      percentage: true,
      includeSuccumbency: true,
      participationType: true,
      lawyer: {
        select: { id: true, name: true, defaultPercentage: true },
      },
      process: {
        select: {
          id: true,
          processNumber: true,
          tenantId: true,
          agreements: { select: { agreementNumber: true } },
        },
      },
    },
    orderBy: { id: "asc" },
  });
  const divergent = links.filter((link) => {
    const expected = money(link.lawyer.defaultPercentage);
    return (
      !link.includeSuccumbency ||
      (expected != null && money(link.percentage) !== expected)
    );
  });
  console.log(`\nVínculos fora da regra: ${divergent.length}`);
  for (const link of divergent) {
    console.log(
      `  vínculo #${link.id} ${link.lawyer.name} no processo ${link.process.processNumber ?? link.process.id} (${link.process.agreements.map((a) => a.agreementNumber).join(", ") || "sem acordo"}) — ${money(link.percentage)}% ${link.includeSuccumbency ? "com" : "SEM"} sucumbência; padrão ${money(link.lawyer.defaultPercentage) ?? "—"}%`,
    );
  }

  if (!args.apply) return;

  const julianoId = Number(args.get("juliano") ?? 0);
  const defaultIds = args.ids("defaults");
  const linkIds = args.ids("links");
  if (defaultIds.length === 0 && linkIds.length === 0)
    throw new Error("--apply exige --defaults=<ids> e/ou --links=<ids>.");

  for (const id of defaultIds) {
    const lawyer = lawyers.find((item) => item.id === id);
    if (!lawyer) throw new Error(`Advogado ${id} não está no dry-run.`);
    if (lawyer.defaultPercentage != null) {
      console.log(`Pulado: ${lawyer.name} já tem padrão.`);
      continue;
    }
    const percentage = id === julianoId ? JULIANO_PERCENT : DEFAULT_PERCENT;
    await prisma.$transaction(async (tx) => {
      await tx.lawyer.update({
        where: { id },
        data: {
          defaultPercentage: percentage,
          defaultIncludeSuccumbency: true,
        },
      });
      await dataFixAudit(tx, {
        tenantId: lawyer.tenantId,
        entityType: "Lawyer",
        entityId: id,
        script: SCRIPT,
        before: {
          defaultPercentage: null,
          defaultIncludeSuccumbency: lawyer.defaultIncludeSuccumbency,
        },
        after: {
          defaultPercentage: percentage,
          defaultIncludeSuccumbency: true,
        },
      });
    });
    console.log(`OK: ${lawyer.name} → ${percentage}% com sucumbência.`);
  }

  for (const id of linkIds) {
    const link = divergent.find((item) => item.id === id);
    if (!link) throw new Error(`Vínculo ${id} não está na lista divergente.`);
    const lawyer = await prisma.lawyer.findUniqueOrThrow({
      where: { id: link.lawyer.id },
      select: { defaultPercentage: true },
    });
    const percentage = money(lawyer.defaultPercentage);
    if (percentage == null)
      throw new Error(
        `Vínculo ${id}: ${link.lawyer.name} ainda não tem padrão (rode --defaults antes).`,
      );
    await prisma.$transaction(async (tx) => {
      await tx.processPartnerLawyer.update({
        where: { id },
        data: { percentage, includeSuccumbency: true },
      });
      await dataFixAudit(tx, {
        tenantId: link.process.tenantId,
        entityType: "ProcessPartnerLawyer",
        entityId: id,
        script: SCRIPT,
        before: {
          percentage: money(link.percentage),
          includeSuccumbency: link.includeSuccumbency,
        },
        after: { percentage, includeSuccumbency: true },
      });
    });
    console.log(
      `OK: vínculo ${id} (${link.lawyer.name}) → ${percentage}% com sucumbência.`,
    );
  }
});
