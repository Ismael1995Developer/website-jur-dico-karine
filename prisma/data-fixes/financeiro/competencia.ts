/**
 * Item 20 — preenche o mês de competência de lançamentos existentes (ex.:
 * pró-labore #228, pago em out/26 e referente a set/26). A coluna nasce
 * vazia na migração: vazio = competência é o mês do vencimento, então nada
 * muda nos números até alguém preencher.
 *
 * Dry-run (padrão): lista as despesas de pró-labore (ou `--categoria=`) sem
 * competência e com vencimento/pagamento em mês diferente, mais os ids de
 * `--set`, com o antes/depois.
 *   npx tsx prisma/data-fixes/financeiro/competencia.ts --tenant=<id>
 *     [--categoria=pro_labore] [--set=228:09-2026]
 *
 * Aplicar — só os pares de `--set` (formato MM-AAAA ou MM/AAAA):
 *   ... --apply --set=228:09-2026,240:10-2026
 */

import {
  dataFixAudit,
  day,
  money,
  prisma,
  runScript,
  tenantWhere,
  type ScriptArgs,
} from "./_shared";
import {
  competenceMonthValue,
  formatCompetenceMonth,
  parseCompetenceMonth,
} from "@/lib/financeiro/competence";

const SCRIPT = "competencia";

function parseSet(args: ScriptArgs): Map<number, string> {
  const pairs = new Map<number, string>();
  for (const raw of (args.get("set") ?? "").split(",")) {
    if (!raw.trim()) continue;
    const [left, right = ""] = raw.split(":");
    const id = Number(left.trim());
    const key = parseCompetenceMonth(right);
    if (!Number.isInteger(id) || id <= 0 || !key)
      throw new Error(`--set: par inválido "${raw}" (use id:MM-AAAA).`);
    pairs.set(id, key);
  }
  return pairs;
}

runScript("Competência de lançamentos existentes (item 20)", async (args) => {
  const category = args.get("categoria") ?? "pro_labore";
  const set = parseSet(args);

  const candidates = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      OR: [
        { category, type: "despesa", competenceMonth: null, canceledAt: null },
        { id: { in: [...set.keys()] } },
      ],
    },
    select: {
      id: true,
      tenantId: true,
      type: true,
      category: true,
      description: true,
      amount: true,
      dueDate: true,
      paidAt: true,
      competenceMonth: true,
      canceledAt: true,
    },
    orderBy: { dueDate: "asc" },
  });

  console.log(
    `Categoria "${category}" sem competência + ids de --set: ${candidates.length}\n`,
  );
  for (const entry of candidates) {
    const target = set.get(entry.id);
    const current = formatCompetenceMonth(entry.competenceMonth);
    console.log(
      `#${entry.id} ${entry.type}/${entry.category} ${money(entry.amount)} venc ${day(entry.dueDate)}${entry.paidAt ? ` pago ${day(entry.paidAt)}` : ""}${entry.canceledAt ? " CANCELADO" : ""} competência ${current ?? "(vazia = mês do vencimento)"}${target ? ` → ${formatCompetenceMonth(competenceMonthValue(target))}` : ""} — ${entry.description}`,
    );
  }
  const unknown = [...set.keys()].filter(
    (id) => !candidates.some((entry) => entry.id === id),
  );
  if (unknown.length > 0)
    throw new Error(
      `Ids de --set não encontrados neste tenant: ${unknown.join(", ")}`,
    );

  if (!args.apply) return;
  if (set.size === 0)
    throw new Error("--apply exige --set=id:MM-AAAA — revise o dry-run antes.");

  for (const [entryId, key] of set) {
    const entry = candidates.find((item) => item.id === entryId)!;
    const value = competenceMonthValue(key);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.financialEntry.updateMany({
        where: {
          id: entryId,
          tenantId: entry.tenantId,
          competenceMonth: entry.competenceMonth,
        },
        data: { competenceMonth: value },
      });
      if (count !== 1)
        throw new Error(
          `Lançamento ${entryId} mudou desde o dry-run — nada gravado.`,
        );
      await dataFixAudit(tx, {
        tenantId: entry.tenantId,
        entityType: "FinancialEntry",
        entityId: entryId,
        script: SCRIPT,
        before: {
          competenceMonth: formatCompetenceMonth(entry.competenceMonth),
        },
        after: { competenceMonth: formatCompetenceMonth(value) },
      });
    });
    console.log(`OK: #${entryId} competência ${formatCompetenceMonth(value)}.`);
  }
});
