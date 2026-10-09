/**
 * Item 19 — "toda retirada da Karine (inclusive gasto pessoal pago no
 * cartão da Kelly) é pró-labore". Procura despesas FORA da categoria
 * `pro_labore` cuja descrição/observação cita os termos abaixo — é só uma
 * lista de candidatos: quem decide o que é retirada é você.
 *
 * Dry-run (padrão):
 *   npx tsx prisma/data-fixes/financeiro/pro-labore-categoria.ts --tenant=<id>
 *     [--termos=karine,kelly,retirada,labore,pessoal]
 *
 * Aplicar — só os ids escolhidos da lista:
 *   ... --apply --ids=231,244
 */

import {
  dataFixAudit,
  day,
  money,
  prisma,
  requireIds,
  runScript,
  tenantWhere,
} from "./_shared";

const SCRIPT = "pro-labore-categoria";
const TARGET = "pro_labore";
const DEFAULT_TERMS = ["karine", "kelly", "retirada", "labore", "pessoal"];

runScript("Retiradas fora de pró-labore (item 19)", async (args) => {
  const terms = (args.get("termos") ?? DEFAULT_TERMS.join(","))
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean);

  const candidates = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      type: "despesa",
      category: { not: TARGET },
      OR: terms.flatMap((term) => [
        { description: { contains: term, mode: "insensitive" as const } },
        { notes: { contains: term, mode: "insensitive" as const } },
      ]),
    },
    select: {
      id: true,
      tenantId: true,
      category: true,
      description: true,
      notes: true,
      amount: true,
      paymentMethod: true,
      dueDate: true,
      paidAt: true,
      canceledAt: true,
      recurrenceId: true,
    },
    orderBy: { dueDate: "asc" },
  });

  console.log(`Termos: ${terms.join(", ")}`);
  console.log(`Candidatos fora de "${TARGET}": ${candidates.length}\n`);
  for (const entry of candidates) {
    console.log(
      `#${entry.id} [${entry.category}] ${money(entry.amount)} ${entry.paymentMethod ?? "—"} venc ${day(entry.dueDate)}${entry.paidAt ? ` pago ${day(entry.paidAt)}` : ""}${entry.canceledAt ? " CANCELADO" : ""}${entry.recurrenceId ? ` [recorrência ${entry.recurrenceId}]` : ""} — ${entry.description}${entry.notes ? ` (obs: ${entry.notes})` : ""}`,
    );
  }

  if (!args.apply) return;
  const ids = requireIds(args, "ids");
  const outside = ids.filter(
    (id) => !candidates.some((item) => item.id === id),
  );
  if (outside.length > 0)
    throw new Error(
      `Fora da lista do dry-run: ${outside.join(", ")} — nada gravado.`,
    );
  for (const id of ids) {
    const entry = candidates.find((item) => item.id === id)!;
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.financialEntry.updateMany({
        where: { id, tenantId: entry.tenantId, category: entry.category },
        data: { category: TARGET },
      });
      if (count !== 1)
        throw new Error(
          `Lançamento ${id} mudou desde o dry-run — nada gravado.`,
        );
      await dataFixAudit(tx, {
        tenantId: entry.tenantId,
        entityType: "FinancialEntry",
        entityId: id,
        script: SCRIPT,
        before: { category: entry.category },
        after: { category: TARGET },
      });
    });
    console.log(`OK: #${id} ${entry.category} → ${TARGET}.`);
  }
});
