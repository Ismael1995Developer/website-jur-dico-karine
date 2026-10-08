/**
 * Item 14 — receitas lançadas no cliente genérico (ex.: honorários 290, 291
 * e 292 em "CORRESPONDENTE/CONSULTA", id 102) porque a chave de agente não
 * enxergava os clientes.
 *
 * Dry-run (padrão): lista as receitas do cliente de origem.
 *   npx tsx prisma/data-fixes/financeiro/revincular-cliente.ts --tenant=<id>
 *     [--origem=102]
 *
 * Aplicar — move só os lançamentos listados, cada um para um cliente do
 * mesmo tenant ou para "cliente a vincular" (sem cliente):
 *   ... --apply --map=290:<clienteId>,291:<clienteId>,292:pendente
 *     [--processos=290:<processoId>]
 *
 * O processo do lançamento é limpo (era do cliente antigo), salvo quando
 * `--processos` indica um processo DO cliente novo. Parcela de acordo nunca
 * é movida por aqui (o cliente dela é o do acordo). O cliente de origem não
 * é apagado: depois de vazio, exclua/arquive pela API se for o caso.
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

type Target = number | "pendente";

function parsePairs(
  args: ScriptArgs,
  name: string,
  allowPending: boolean,
): Map<number, Target> {
  const pairs = new Map<number, Target>();
  for (const raw of (args.get(name) ?? "").split(",")) {
    if (!raw.trim()) continue;
    const [entry, target] = raw.split(":").map((value) => value.trim());
    const entryId = Number(entry);
    const targetValue =
      allowPending && target === "pendente" ? "pendente" : Number(target);
    if (
      !Number.isInteger(entryId) ||
      entryId <= 0 ||
      (targetValue !== "pendente" &&
        (!Number.isInteger(targetValue) || targetValue <= 0))
    )
      throw new Error(`--${name}: par inválido "${raw}" (use id:destino).`);
    pairs.set(entryId, targetValue);
  }
  return pairs;
}

runScript("Revincular receitas do cliente genérico", async (args) => {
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
  const map = parsePairs(args, "map", true);
  if (map.size === 0)
    throw new Error(
      "--apply exige --map=lancamento:cliente (ou :pendente) — revise o dry-run antes.",
    );
  const processMap = parsePairs(args, "processos", false);

  for (const [entryId, target] of map) {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry)
      throw new Error(
        `Lançamento ${entryId} não é do cliente ${source.id} neste tenant.`,
      );
    if (entry.agreementInstallment)
      throw new Error(
        `Lançamento ${entryId} é parcela de acordo — mude o cliente pelo acordo.`,
      );
    if (target === "pendente" && entry.type !== "receita")
      throw new Error(
        `Lançamento ${entryId} é ${entry.type}: "a vincular" vale só para receita.`,
      );
    const clientId = target === "pendente" ? null : target;
    if (clientId !== null) {
      const client = await prisma.client.findFirst({
        where: { id: clientId, tenantId: source.tenantId },
        select: { id: true },
      });
      if (!client)
        throw new Error(
          `Cliente ${clientId} não encontrado no tenant do lançamento ${entryId}.`,
        );
    }
    const processId = processMap.get(entryId);
    if (processId !== undefined) {
      if (clientId === null)
        throw new Error(
          `Lançamento ${entryId}: processo exige cliente (não use com "pendente").`,
        );
      const process = await prisma.process.findFirst({
        where: { id: processId as number, clientId, tenantId: source.tenantId },
        select: { id: true },
      });
      if (!process)
        throw new Error(
          `Processo ${processId} não pertence ao cliente ${clientId}.`,
        );
    }
    const nextProcessId = (processId as number | undefined) ?? null;

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.financialEntry.updateMany({
        where: { id: entryId, clientId: source.id, tenantId: source.tenantId },
        data: { clientId, processId: nextProcessId },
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
        after: { clientId, processId: nextProcessId },
      });
    });
    console.log(
      `OK: #${entryId} → ${clientId === null ? "cliente a vincular" : `cliente ${clientId}`}${nextProcessId ? ` (processo ${nextProcessId})` : ""}.`,
    );
  }
});
