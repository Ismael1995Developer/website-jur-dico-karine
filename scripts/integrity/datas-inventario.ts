/**
 * DATA-02 — inventário SOMENTE LEITURA de prazos e audiências suspeitos.
 *
 * Não executa UPDATE, DELETE nem INSERT (a consulta roda em transação
 * `READ ONLY`), não fala com serviço externo e não toca o Google Agenda.
 *
 * Uso:
 *   # modo de teste, sem banco, com dados fictícios
 *   npx tsx scripts/integrity/datas-inventario.ts --synthetic --out=./saida
 *
 *   # Em produção use o usuário criado por criar-usuario-leitura.sql (só
 *   # SELECT em Hearing, Deadline e Process; sessão sempre read-only).
 *
 *   # banco real/de teste: a URL vem SÓ de INVENTARIO_DATABASE_URL (o
 *   # DATABASE_URL do .env é ignorado de propósito) e o alvo precisa ser
 *   # confirmado por extenso.
 *   INVENTARIO_DATABASE_URL="postgresql://usuario_leitura:...@host:5432/banco" \
 *     npx tsx scripts/integrity/datas-inventario.ts \
 *     --confirm-db=host:5432/banco --from=2026-06-01 --to=2026-10-02 \
 *     [--tenant=<id>] [--include-cnj] [--out=./saida]
 *
 * Saída em --out: `resumo.md` (só contagens) e `itens.csv` (ids). O CSV é
 * sigiloso: guarde cifrado e fora do Git. O CNJ só entra com --include-cnj.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createPrismaClient } from "../../src/lib/prisma-client";
import {
  classificarAudiencia,
  classificarPrazo,
  dadosSinteticos,
  inventariar,
  paraCsv,
  resumir,
  resumoMarkdown,
  type ItemInventario,
} from "../../src/lib/integridade/datas-inventario";
import {
  addDaysToDateKey,
  saoPauloDateTimeToInstant,
} from "../../src/lib/datas";

function arg(nome: string): string | null {
  const prefixo = `--${nome}=`;
  const achado = process.argv.slice(2).find((a) => a.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : null;
}
const flag = (nome: string) => process.argv.slice(2).includes(`--${nome}`);

function alvo(url: string): string {
  const u = new URL(url);
  return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
}

function dia(nome: string, fim = false): Date | undefined {
  const valor = arg(nome);
  if (!valor) return undefined;
  // Meia-noite de São Paulo; --to é exclusivo (vale o dia seguinte 00:00 SP).
  return saoPauloDateTimeToInstant(
    fim ? addDaysToDateKey(valor, 1) : valor,
    "00:00",
  );
}

async function main(): Promise<void> {
  const agora = new Date();
  const incluirCnj = flag("include-cnj");
  const de = dia("from");
  const ate = dia("to", true);
  const periodo = `${arg("from") ?? "início"} a ${arg("to") ?? "corte"}`;
  let itens: ItemInventario[];
  let origem: { modo: string; banco: string };

  if (flag("synthetic")) {
    const dados = dadosSinteticos();
    itens = [
      ...dados.audiencias.flatMap((r) => classificarAudiencia(r, agora)),
      ...dados.prazos.flatMap((r) => classificarPrazo(r, agora)),
    ];
    origem = { modo: "sintético (sem banco)", banco: "n/a" };
  } else {
    const url = process.env.INVENTARIO_DATABASE_URL;
    if (!url) {
      throw new Error(
        "Defina INVENTARIO_DATABASE_URL (o DATABASE_URL do .env é ignorado) ou use --synthetic.",
      );
    }
    const banco = alvo(url);
    if (arg("confirm-db") !== banco) {
      throw new Error(
        `Confirme o alvo: --confirm-db=${banco} (recusado para evitar rodar no banco errado).`,
      );
    }
    const client = createPrismaClient(url);
    try {
      itens = await inventariar(client, {
        agora,
        de,
        ate,
        tenantId: arg("tenant"),
        incluirCnj,
      });
    } finally {
      await client.$disconnect();
    }
    origem = { modo: "banco (transação READ ONLY)", banco };
  }

  const resumo = resumir(itens);
  const out = path.resolve(arg("out") ?? `./relatorio-datas-${Date.now()}`);
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "itens.csv"), paraCsv(itens), { mode: 0o600 });
  writeFileSync(
    path.join(out, "resumo.md"),
    resumoMarkdown(resumo, { geradoEm: agora, periodo, ...origem }),
  );

  // Log só com contagens: nenhum id, número de processo ou nome.
  console.log(`[datas-inventario] ${origem.modo} | ${origem.banco}`);
  console.log(
    `[datas-inventario] H1=${resumo.porGrupo.H1} H2=${resumo.porGrupo.H2} H3=${resumo.porGrupo.H3} (futuros/abertos: ${resumo.futuroOuAbertoPorGrupo.H1}/${resumo.futuroOuAbertoPorGrupo.H2}/${resumo.futuroOuAbertoPorGrupo.H3})`,
  );
  console.log(`[datas-inventario] relatório em ${out} (itens.csv é sigiloso)`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
});
