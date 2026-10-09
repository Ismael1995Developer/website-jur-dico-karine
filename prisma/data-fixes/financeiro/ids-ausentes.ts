/**
 * Item 17 — confere no banco se os ids ausentes da faixa do gerador
 * (297–299, 310–312, 323–325, 336–338, 349–351) foram apagados ou nunca
 * existiram. SÓ LEITURA: não tem `--apply`.
 *
 *   npx tsx prisma/data-fixes/financeiro/ids-ausentes.ts --tenant=<id>
 *     [--de=297] [--ate=361]
 *
 * Esperado (análise do código): ids "queimados" pelo INSERT … ON CONFLICT
 * DO NOTHING do gerador antigo — a sequência do PostgreSQL avança mesmo na
 * linha que conflita. Nesse caso não há AuditLog de exclusão para eles e
 * não há o que recuperar (nunca houve linha). Se aparecer DELETE/DELETE_TITLE
 * abaixo, a hipótese cai: pare e revise antes de qualquer correção.
 */

import { day, money, prisma, runScript } from "./_shared";

runScript("Ids ausentes em FinancialEntry (item 17)", async (args) => {
  if (args.apply) throw new Error("Script só de leitura — não há --apply.");
  const from = Number(args.get("de") ?? 297);
  const to = Number(args.get("ate") ?? 361);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to)
    throw new Error("--de/--ate inválidos.");

  // Sem filtro de tenant de propósito: a sequência de id é global.
  const existing = await prisma.financialEntry.findMany({
    where: { id: { gte: from, lte: to } },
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
    orderBy: { id: "asc" },
  });
  const present = new Set(existing.map((row) => row.id));
  const missing: number[] = [];
  for (let id = from; id <= to; id += 1) if (!present.has(id)) missing.push(id);

  console.log(
    `Faixa ${from}–${to}: ${existing.length} existem, ${missing.length} ausentes.`,
  );
  console.log(`Ausentes: ${missing.join(", ") || "(nenhum)"}\n`);

  console.log("Existentes (id · recorrência/período · criado em):");
  for (const row of existing) {
    if (args.tenantId && row.tenantId !== args.tenantId) continue;
    console.log(
      `#${row.id} ${row.recurrenceId ? `rec ${row.recurrenceId}/${row.recurrencePeriod}` : "avulso"} ${money(row.amount)} venc ${day(row.dueDate)} criado ${row.createdAt.toISOString()} — ${row.description}`,
    );
  }

  const audits = await prisma.auditLog.findMany({
    where: {
      entityType: "FinancialEntry",
      entityId: { in: missing.map(String) },
    },
    select: {
      id: true,
      action: true,
      entityId: true,
      createdAt: true,
      actorId: true,
    },
    orderBy: { createdAt: "asc" },
  });
  console.log(`\nAuditLog com entityId entre os ausentes: ${audits.length}`);
  for (const audit of audits)
    console.log(
      `  ${audit.createdAt.toISOString()} ${audit.action} #${audit.entityId} (ator ${audit.actorId ?? "—"})`,
    );

  // DELETE_TITLE registra só o id pedido e apaga o grupo inteiro: lista
  // todos os da janela em que a faixa foi criada.
  const since = existing[0]?.createdAt;
  if (since) {
    const titles = await prisma.auditLog.findMany({
      where: {
        entityType: "FinancialEntry",
        action: { in: ["DELETE", "DELETE_TITLE"] },
        createdAt: { gte: since },
      },
      select: { action: true, entityId: true, createdAt: true, changes: true },
      orderBy: { createdAt: "asc" },
    });
    console.log(
      `Exclusões de lançamento desde ${since.toISOString()}: ${titles.length}`,
    );
    for (const audit of titles)
      console.log(
        `  ${audit.createdAt.toISOString()} ${audit.action} #${audit.entityId} ${JSON.stringify(audit.changes)}`,
      );
  }

  const [sequence] = await prisma.$queryRaw<{ last_value: bigint }[]>`
    SELECT last_value FROM "FinancialEntry_id_seq"`;
  console.log(
    `\nSequência FinancialEntry_id_seq: last_value = ${sequence?.last_value ?? "?"}`,
  );
});
