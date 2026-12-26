/**
 * Correção dos posts do blog já gravados no banco (tabela Post).
 *
 *   npx tsx prisma/data-fixes/blog/corrigir-posts.ts            # dry-run (padrão)
 *   npx tsx prisma/data-fixes/blog/corrigir-posts.ts --apply    # grava
 *   ... --slug=atendimento-juridico-online                      # só um post
 *
 * O que corrige:
 * 1. "Atendimento jurídico online": remove valores, preços e descontos
 *    (Provimento 205/2021 da OAB, art. 3º, I).
 * 2. Posts de janeiro/2024: autor passa a ser a Dra. Karine (usuário cujo
 *    nome contém "Karine") e sai o "# Título" repetido no corpo.
 * 3. "Assédio eleitoral no trabalho" e "Trabalhar no feriado de 7 de
 *    Setembro...": subtítulos gravados como parágrafo viram "## ".
 *
 * Dry-run só lê e mostra cada mudança. Com --apply, cada post alterado gera
 * um AuditLog DATA_FIX com o conteúdo e o autor anteriores (para desfazer).
 * Requer DATABASE_URL.
 */

import { Prisma } from "@prisma/client";
import { createPrismaClient } from "../../../src/lib/prisma-client";
import {
  removerH1Duplicado,
  removerPrecos,
  subtitulosParaH2,
  type ResultadoCorrecao,
} from "../../../src/lib/blog-correcoes";

const prisma = createPrismaClient();
const SCRIPT = "blog/corrigir-posts";

const args = new Map<string, string>();
for (const arg of process.argv.slice(2)) {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(arg);
  if (m) args.set(m[1], m[2] ?? "true");
}
const APLICAR = args.has("apply");
const SO_SLUG = args.get("slug") ?? null;

function bancoAlvo(): string {
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    return `${url.hostname}:${url.port || "5432"}${url.pathname}`;
  } catch {
    return "(DATABASE_URL inválida ou ausente)";
  }
}

const ehAtendimentoOnline = (t: string) =>
  /atendimento jur[ií]dico online/i.test(t);
const ehSetembro2026 = (t: string) =>
  /ass[eé]dio eleitoral/i.test(t) || /7 de setembro/i.test(t);
const ehJaneiro2024 = (d: Date | null) =>
  !!d && d.getUTCFullYear() === 2024 && d.getUTCMonth() === 0;

async function main() {
  console.log(`\n=== Correção de posts do blog ===`);
  console.log(`Banco: ${bancoAlvo()}`);
  console.log(
    APLICAR ? "MODO: APLICAR (grava)\n" : "MODO: dry-run (só leitura)\n",
  );

  const karine = await prisma.user.findFirst({
    where: { name: { contains: "Karine", mode: "insensitive" }, active: true },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  console.log(
    karine
      ? `Autora: ${karine.name} (user #${karine.id})`
      : "AVISO: nenhum usuário ativo com 'Karine' no nome; o autor não será trocado (o site já exibe 'Dra. Karine Paulino').",
  );

  const posts = await prisma.post.findMany({
    where: SO_SLUG ? { slug: SO_SLUG } : {},
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      title: true,
      content: true,
      authorId: true,
      publishedAt: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });

  let alterados = 0;
  for (const post of posts) {
    const data = post.publishedAt ?? post.createdAt;
    const mudancas: string[] = [];
    let conteudo = post.content;
    const aplicar = (r: ResultadoCorrecao) => {
      conteudo = r.conteudo;
      mudancas.push(...r.mudancas);
    };

    if (ehAtendimentoOnline(post.title)) aplicar(removerPrecos(conteudo));
    if (ehJaneiro2024(data)) aplicar(removerH1Duplicado(conteudo, post.title));
    if (ehSetembro2026(post.title)) aplicar(subtitulosParaH2(conteudo));

    const trocarAutor =
      ehJaneiro2024(data) && karine !== null && post.authorId !== karine.id;
    if (trocarAutor) {
      mudancas.push(`autor: ${post.author?.name ?? "?"} → ${karine!.name}`);
    }

    if (mudancas.length === 0 || (conteudo === post.content && !trocarAutor)) {
      continue;
    }

    alterados++;
    console.log(`\n#${post.id} ${post.slug} — "${post.title}"`);
    for (const m of mudancas) console.log(`   - ${m}`);

    if (!APLICAR) continue;

    await prisma.$transaction(async (tx) => {
      await tx.post.update({
        where: { id: post.id },
        data: {
          content: conteudo,
          ...(trocarAutor && { authorId: karine!.id }),
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: null,
          actorId: null,
          action: "DATA_FIX",
          entityType: "Post",
          entityId: String(post.id),
          changes: {
            script: SCRIPT,
            before: { content: post.content, authorId: post.authorId },
            after: {
              content: conteudo,
              authorId: trocarAutor ? karine!.id : post.authorId,
            },
            mudancas,
          } as Prisma.InputJsonValue,
        },
      });
    });
    console.log("   ✔ gravado");
  }

  console.log(
    `\n${alterados} post(s) ${APLICAR ? "corrigido(s)" : "com correção pendente"} de ${posts.length} lido(s).`,
  );
  if (!APLICAR && alterados > 0) {
    console.log("Revise acima e rode de novo com --apply para gravar.");
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
