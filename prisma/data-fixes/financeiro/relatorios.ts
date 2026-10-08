/**
 * Relatórios SOMENTE LEITURA para decisão humana (nada é gravado):
 *
 *   --relatorio=duplicados    item 3 — parcelamentos iguais do mesmo cliente
 *                             nos mesmos meses (caso Milena). Para corrigir,
 *                             cancele o título duplicado pela tela.
 *   --relatorio=honorarios    item 6 — parcelas com honorário acima do valor
 *                             final e sem justificativa (caso Rossoni).
 *   --relatorio=datas         item 5 — vencimento/pagamento fora da faixa ou
 *                             anterior ao ano do processo.
 *   --relatorio=recorrencias  item 8 — meses faltando ou duplicados nas
 *                             recorrências ativas (pró-labore, aluguel…) e
 *                             lançamentos avulsos que repetem uma ocorrência.
 *
 *   npx tsx prisma/data-fixes/financeiro/relatorios.ts --tenant=<id> --relatorio=duplicados
 */

import {
  findDuplicatePlans,
  type ExistingPlan,
} from "@/lib/financeiro/duplicates";
import { dateRangeWarnings } from "@/lib/financeiro/date-guards";
import {
  plannedOccurrences,
  type RecurrenceFrequency,
} from "@/lib/financeiro/recurrence/schedule";
import { saoPauloDateKey } from "@/lib/datas";
import {
  day,
  money,
  prisma,
  runScript,
  tenantWhere,
  type ScriptArgs,
} from "./_shared";

async function duplicados(args: ScriptArgs) {
  const rows = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      canceledAt: null,
      clientId: { not: null },
      installmentGroupId: { not: null },
      installmentTotal: { gt: 1 },
    },
    select: {
      clientId: true,
      type: true,
      installmentGroupId: true,
      description: true,
      amount: true,
      dueDate: true,
      client: { select: { name: true } },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
  const byClient = new Map<string, Map<string, ExistingPlan>>();
  const names = new Map<string, string>();
  for (const row of rows) {
    const clientKey = `${row.clientId}:${row.type}`;
    names.set(clientKey, row.client?.name ?? String(row.clientId));
    const plans = byClient.get(clientKey) ?? new Map<string, ExistingPlan>();
    const key = row.installmentGroupId as string;
    const plan = plans.get(key) ?? {
      key,
      description: row.description,
      installments: [],
    };
    plan.installments.push({
      amount: money(row.amount) ?? 0,
      dueDate: day(row.dueDate) ?? "",
    });
    plans.set(key, plan);
    byClient.set(clientKey, plans);
  }
  let found = 0;
  for (const [clientKey, plans] of byClient) {
    const list = [...plans.values()];
    for (let i = 0; i < list.length; i += 1) {
      for (const match of findDuplicatePlans(
        list[i].installments,
        list.slice(i + 1),
      )) {
        found += 1;
        console.log(
          `${names.get(clientKey)} (${clientKey.split(":")[1]}): "${list[i].description}" [${list[i].key}] x "${match.description}" [${match.key}] — R$ ${match.amount} em ${match.months.join(", ")}`,
        );
      }
    }
  }
  console.log(`\nPares suspeitos: ${found}`);
}

async function honorarios(args: ScriptArgs) {
  const rows = await prisma.agreementInstallment.findMany({
    where: {
      feeOverrideReason: null,
      agreement: { ...tenantWhere(args) },
    },
    select: {
      id: true,
      installmentNumber: true,
      baseAmount: true,
      adjustmentAmount: true,
      discountAmount: true,
      feeAmount: true,
      agreement: {
        select: { agreementNumber: true, client: { select: { name: true } } },
      },
    },
    orderBy: { id: "asc" },
  });
  const above = rows.filter((row) => {
    const final =
      (money(row.baseAmount) ?? 0) +
      (money(row.adjustmentAmount) ?? 0) -
      (money(row.discountAmount) ?? 0);
    return (money(row.feeAmount) ?? 0) > final + 0.005;
  });
  for (const row of above) {
    const final =
      (money(row.baseAmount) ?? 0) +
      (money(row.adjustmentAmount) ?? 0) -
      (money(row.discountAmount) ?? 0);
    console.log(
      `parcela ${row.id} — ${row.agreement.client.name}, acordo ${row.agreement.agreementNumber} nº ${row.installmentNumber}: honorário R$ ${money(row.feeAmount)} > parcela R$ ${final.toFixed(2)}`,
    );
  }
  console.log(
    `\nParcelas com honorário acima da parcela sem justificativa: ${above.length}`,
  );
}

async function datas(args: ScriptArgs) {
  const rows = await prisma.financialEntry.findMany({
    where: { ...tenantWhere(args) },
    select: {
      id: true,
      description: true,
      dueDate: true,
      paidAt: true,
      process: { select: { processNumber: true } },
    },
    orderBy: { id: "asc" },
  });
  const today = saoPauloDateKey(new Date());
  let count = 0;
  for (const row of rows) {
    const warnings = dateRangeWarnings({
      dueDate: row.dueDate,
      paidAt: row.paidAt,
      processNumber: row.process?.processNumber ?? null,
    });
    const paid = day(row.paidAt);
    if (paid && paid > today)
      warnings.push({
        code: "DATE_RANGE",
        message: `Pagamento no futuro (${paid}).`,
      });
    if (warnings.length === 0) continue;
    count += 1;
    console.log(
      `#${row.id} "${row.description}": ${warnings.map((w) => w.message).join(" | ")}`,
    );
  }
  console.log(`\nLançamentos com data suspeita: ${count}`);
}

async function recorrencias(args: ScriptArgs) {
  const today = saoPauloDateKey(new Date());
  const rules = await prisma.financialRecurrence.findMany({
    where: { ...tenantWhere(args), status: "ATIVA" },
    orderBy: { id: "asc" },
  });
  for (const rule of rules) {
    const occurrences = await prisma.financialEntry.findMany({
      where: { recurrenceId: rule.id },
      select: { recurrencePeriod: true, canceledAt: true },
    });
    const counts = new Map<string, number>();
    for (const item of occurrences) {
      if (!item.recurrencePeriod) continue;
      counts.set(
        item.recurrencePeriod,
        (counts.get(item.recurrencePeriod) ?? 0) + 1,
      );
    }
    const planned = plannedOccurrences(
      {
        frequency: rule.frequency as RecurrenceFrequency,
        interval: rule.interval,
        startDate: day(rule.startDate) ?? today,
        endDate: day(rule.endDate),
        dueDay: rule.dueDay,
      },
      day(rule.generateFrom) ?? today,
      today,
    );
    const missing = planned
      .filter((item) => !counts.has(item.period))
      .map((item) => item.period);
    const duplicated = [...counts]
      .filter(([, n]) => n > 1)
      .map(([period]) => period);

    const manual = await prisma.financialEntry.findMany({
      where: {
        tenantId: rule.tenantId,
        recurrenceId: null,
        type: "despesa",
        canceledAt: null,
        description: { equals: rule.description, mode: "insensitive" },
      },
      select: { id: true, dueDate: true, amount: true },
    });
    const overlapping = manual.filter((entry) =>
      counts.has((day(entry.dueDate) ?? "").slice(0, 7)),
    );

    if (missing.length || duplicated.length || overlapping.length) {
      console.log(
        `Regra #${rule.id} "${rule.description}" (R$ ${money(rule.amount)}):`,
      );
      if (missing.length)
        console.log(`  meses faltando até o horizonte: ${missing.join(", ")}`);
      if (duplicated.length)
        console.log(`  períodos duplicados: ${duplicated.join(", ")}`);
      for (const entry of overlapping)
        console.log(
          `  avulso #${entry.id} repete ${day(entry.dueDate)} R$ ${money(entry.amount)}`,
        );
    }
  }
  console.log(
    `\n${rules.length} regra(s) ativa(s) analisada(s). Meses faltando são preenchidos pela sincronização (tela ou POST /recorrencias/sincronizar).`,
  );
}

const REPORTS: Record<string, (args: ScriptArgs) => Promise<void>> = {
  duplicados,
  honorarios,
  datas,
  recorrencias,
};

runScript("Relatórios do Financeiro (somente leitura)", async (args) => {
  if (args.apply)
    throw new Error("Relatórios não gravam nada — remova --apply.");
  const name = args.get("relatorio") ?? "";
  const report = REPORTS[name];
  if (!report)
    throw new Error(`Use --relatorio=${Object.keys(REPORTS).join("|")}`);
  await report(args);
});
