/**
 * Item 17/6 — ocorrências de recorrência geradas além do horizonte pelo
 * gerador antigo (12 meses). Cancelamento LÓGICO, nunca exclusão: o
 * lançamento fica, com `canceledAt` e o motivo abaixo, e pode ser reaberto.
 *
 * Dry-run (padrão): lista as ocorrências em aberto (não pagas, não
 * canceladas) com vencimento depois do fim de M+n — o mesmo conjunto que os
 * cards mostram como "despesas futuras".
 *   npx tsx prisma/data-fixes/financeiro/recorrencias-excedentes.ts --tenant=<id>
 *
 * Aplicar — só os ids escolhidos da lista:
 *   ... --apply --ids=300,301,302
 *
 * ATENÇÃO: o gerador nunca recria um período que já existe, nem cancelado
 * (é o "pular este mês"). Cancelar estas ocorrências faz esses meses ficarem
 * SEM a despesa quando entrarem no horizonte — para voltarem, é preciso
 * reabrir cada lançamento. Sem cancelar, elas já ficam fora de "a pagar".
 */

import {
  futureRecurrenceWhere,
  recurrenceHorizonLimit,
} from "@/lib/financeiro/payment-where";
import {
  dataFixAudit,
  day,
  money,
  prisma,
  requireIds,
  runScript,
  tenantWhere,
} from "./_shared";

const SCRIPT = "recorrencias-excedentes";
const REASON = "gerado em excesso pelo gerador antigo";

runScript("Recorrências geradas além do horizonte (item 6)", async (args) => {
  const now = new Date();
  console.log(
    `Horizonte: vencimentos a partir de ${day(recurrenceHorizonLimit(now))} são "futuros".\n`,
  );

  const entries = await prisma.financialEntry.findMany({
    where: {
      ...tenantWhere(args),
      ...futureRecurrenceWhere(now),
      canceledAt: null,
    },
    select: {
      id: true,
      tenantId: true,
      recurrenceId: true,
      recurrencePeriod: true,
      description: true,
      amount: true,
      dueDate: true,
      createdAt: true,
    },
    orderBy: [{ recurrenceId: "asc" }, { dueDate: "asc" }],
  });

  let total = 0;
  let lastRule: number | null = null;
  for (const entry of entries) {
    if (entry.recurrenceId !== lastRule) {
      lastRule = entry.recurrenceId;
      const count = entries.filter((e) => e.recurrenceId === lastRule).length;
      console.log(`\nRecorrência ${lastRule} — ${count} ocorrência(s):`);
    }
    total += money(entry.amount) ?? 0;
    console.log(
      `  #${entry.id} ${entry.recurrencePeriod} ${money(entry.amount)} venc ${day(entry.dueDate)} criado ${day(entry.createdAt)} — ${entry.description}`,
    );
  }
  console.log(
    `\nTotal: ${entries.length} ocorrência(s), R$ ${total.toFixed(2)}. Ids: ${entries.map((e) => e.id).join(",") || "(nenhum)"}`,
  );
  console.log(
    "\nAtenção: cancelado não é regerado. Quando o mês entrar no horizonte, a despesa só volta reabrindo o lançamento.",
  );

  if (!args.apply) return;
  const ids = requireIds(args, "ids");
  const outside = ids.filter((id) => !entries.some((item) => item.id === id));
  if (outside.length > 0)
    throw new Error(
      `Fora da lista do dry-run: ${outside.join(", ")} — nada gravado.`,
    );
  for (const id of ids) {
    const entry = entries.find((item) => item.id === id)!;
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.financialEntry.updateMany({
        where: {
          id,
          tenantId: entry.tenantId,
          recurrenceId: entry.recurrenceId,
          paidAt: null,
          canceledAt: null,
        },
        // Não pago: não há baixa a preservar em canceledPaid*.
        data: { canceledAt: now, cancelReason: REASON, canceledById: null },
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
        before: { canceledAt: null, cancelReason: null },
        after: { canceledAt: now.toISOString(), cancelReason: REASON },
      });
    });
    console.log(`OK: #${id} cancelado (${REASON}).`);
  }
});
