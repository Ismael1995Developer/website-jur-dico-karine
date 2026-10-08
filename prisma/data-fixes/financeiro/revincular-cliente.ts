/**
 * Item 14 — receitas lançadas no cliente genérico (ex.: honorários 290, 291
 * e 292 em "CORRESPONDENTE/CONSULTA", id 102) porque a chave de agente não
 * enxergava os clientes.
 *
 * Dry-run (padrão): lista os lançamentos do cliente de origem.
 *   npx tsx prisma/data-fixes/financeiro/revincular-cliente.ts --tenant=<id>
 *     [--origem=102]
 *
 * Aplicar — move só os lançamentos listados, cada um para um cliente do
 * mesmo tenant:
 *   ... --apply --map=290:<clienteId>,291:<clienteId>,292:<clienteId>
 *     [--processos=290:<processoId>]
 *
 * O processo do lançamento é limpo (era do cliente antigo), salvo quando
 * `--processos` indica um processo DO cliente novo. Parcela de acordo nunca
 * é movida por aqui (o cliente dela é o do acordo). O cliente de origem não
 * é apagado nem arquivado.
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

const SCRIPT = "revincular-cliente";
const DEFAULT_SOURCE = 102;

function parsePairs(args: ScriptArgs, name: string): Map<number, number> {
  const pairs = new Map<number, number>();
  for (const raw of (args.get(name) ?? "").split(",")) {
    if (!raw.trim()) continue;
    const [left, right] = raw.split(":").map((value) => Number(value.trim()));
    if (
      !Number.isInteger(left) ||
      left <= 0 ||
      !Number.isInteger(right) ||
      right <= 0
    )
      throw new Error(`--${name}: par inválido "${raw}" (use id:destino).`);
    pairs.set(left, right);
  }
  return pairs;
}

runScript("Revincular lançamentos do cliente genérico", async (args) => {
  const sourceId = Number(args.get("origem") ?? DEFAULT_SOURCE);
  const source = await prisma.client.findFirst({
    where: { id: sourceId, ...tenantWhere(args) },
    select: { id: true, name: true, tenantId: true },
  });
  if (!source) throw new Error(`Cliente de origem ${sourceId} não encontrado.`);
  console.log(`Origem: #${source.id} ${source.name}\n`);

  const entries = await prisma.financialEntry.findMany({
    where: { clientId: source.id, tenantId: source.tenantId },
    select: {
      id: true,
      type: true,
      description: true,
      amount: true,
      dueDate: true,
      paidAt: true,
      canceledAt: true,
      processId: true,
      agreementInstallment: { select: { id: true } },
    },
    orderBy: { id: "asc" },
  });
  for (const entry of entries) {
    console.log(
      `#${entry.id} ${entry.type} ${money(entry.amount)} venc ${day(entry.dueDate)}${entry.paidAt ? ` pago ${day(entry.paidAt)}` : ""}${entry.canceledAt ? " CANCELADO" : ""} — ${entry.description}${entry.processId ? ` [processo ${entry.processId}]` : ""}${entry.agreementInstallment ? " [PARCELA DE ACORDO — não movível aqui]" : ""}`,
    );
  }
  const [processes, agreements] = await Promise.all([
    prisma.process.count({ where: { clientId: source.id } }),
    prisma.agreement.count({ where: { clientId: source.id } }),
  ]);
  console.log(
    `\nOutros vínculos do cliente de origem: ${processes} processo(s), ${agreements} acordo(s).`,
  );

  if (!args.apply) return;
  const map = parsePairs(args, "map");
  if (map.size === 0)
    throw new Error(
      "--apply exige --map=lancamento:cliente — revise o dry-run antes.",
    );
  const processMap = parsePairs(args, "processos");

  for (const [entryId, clientId] of map) {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry)
      throw new Error(
        `Lançamento ${entryId} não é do cliente ${source.id} neste tenant.`,
      );
    if (entry.agreementInstallment)
      throw new Error(
        `Lançamento ${entryId} é parcela de acordo — mude o cliente pelo acordo.`,
      );
    const client = await prisma.client.findFirst({
      where: { id: clientId, tenantId: source.tenantId },
      select: { id: true },
    });
    if (!client)
      throw new Error(
        `Cliente ${clientId} não encontrado no tenant do lançamento ${entryId}.`,
      );
    const processId = processMap.get(entryId) ?? null;
    if (processId !== null) {
      const process = await prisma.process.findFirst({
        where: { id: processId, clientId, tenantId: source.tenantId },
        select: { id: true },
      });
      if (!process)
        throw new Error(
          `Processo ${processId} não pertence ao cliente ${clientId}.`,
        );
    }

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.financialEntry.updateMany({
        where: { id: entryId, clientId: source.id, tenantId: source.tenantId },
        data: { clientId, processId },
      });
      if (count !== 1)
        throw new Error(
          `Lançamento ${entryId} mudou desde o dry-run — nada gravado.`,
        );
      await dataFixAudit(tx, {
        tenantId: source.tenantId,
        entityType: "FinancialEntry",
        entityId: entryId,
        script: SCRIPT,
        before: { clientId: source.id, processId: entry.processId },
        after: { clientId, processId },
      });
    });
    console.log(
      `OK: #${entryId} → cliente ${clientId}${processId ? ` (processo ${processId})` : ""}.`,
    );
  }
});
