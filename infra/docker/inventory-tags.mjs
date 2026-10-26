#!/usr/bin/env node
/**
 * SEC-03 — inventário SOMENTE LEITURA das tags da imagem no Docker Hub.
 *
 * Lê a API pública do Docker Hub (GET) e o histórico local do Git. Não faz
 * login, não apaga, não publica e não altera nada. Não imprime segredo
 * nenhum (o segredo histórico nem é lido: só se pergunta se o commit da tag
 * veio antes ou depois da correção).
 *
 * Uso (na raiz do repositório, com o histórico completo):
 *   node infra/docker/inventory-tags.mjs [repositório] [--json]
 *
 * Classificação de cada tag `sha-<commit>`:
 *   EXPOSTA   = o commit é posterior à introdução do `init-db.js` com
 *               credencial literal e NÃO contém o commit da correção.
 *   CORRIGIDA = o commit contém a correção.
 *   DESCONHECIDA = o commit não existe neste clone (rode `git fetch --all`).
 * `latest` e `buildcache` são classificadas pelo digest/trabalho do CI.
 */

import { execFileSync } from "node:child_process";

const REPO =
  process.argv.find((a) => /^[\w.-]+\/[\w.-]+$/.test(a)) ??
  "ismaelcodedev/website-juridico-karine";
const COMO_JSON = process.argv.includes("--json");

// Commits de referência (ver BACKLOG S-21 / SEC-00).
const INTRODUCAO = "9e2fe26"; // 2026-06-14: admin dev por e-mail em scripts/init-db.js
const CORRECAO = "ea97df4"; // 2026-09-07: Onda 0 da Fase 2 — segredos fora do código

function git(...args) {
  try {
    execFileSync("git", args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const temCommit = (c) => git("cat-file", "-e", `${c}^{commit}`);
const ehAncestral = (a, b) => git("merge-base", "--is-ancestor", a, b);

function classificar(nome) {
  const m = /^sha-([0-9a-f]{7,40})$/.exec(nome);
  if (!m) return "ESPECIAL";
  const commit = m[1];
  if (!temCommit(commit)) return "DESCONHECIDA";
  if (ehAncestral(CORRECAO, commit)) return "CORRIGIDA";
  if (ehAncestral(INTRODUCAO, commit)) return "EXPOSTA";
  return "ANTERIOR_A_INTRODUCAO";
}

async function todasAsTags() {
  const tags = [];
  let url = `https://hub.docker.com/v2/repositories/${REPO}/tags?page_size=100`;
  while (url) {
    const resposta = await fetch(url);
    if (!resposta.ok)
      throw new Error(
        `Docker Hub respondeu ${resposta.status} (repositório privado ou inexistente?)`,
      );
    const pagina = await resposta.json();
    tags.push(...pagina.results);
    url = pagina.next;
  }
  return tags;
}

const repo = await fetch(`https://hub.docker.com/v2/repositories/${REPO}/`);
const meta = repo.ok ? await repo.json() : null;
const tags = await todasAsTags();

const linhas = tags
  .map((t) => ({
    tag: t.name,
    atualizada: t.last_updated?.slice(0, 10) ?? "",
    digest: (t.images?.[0]?.digest ?? t.digest ?? "").slice(0, 19),
    classe: classificar(t.name),
  }))
  .sort((a, b) => a.atualizada.localeCompare(b.atualizada));

const contagem = linhas.reduce(
  (acc, l) => ({ ...acc, [l.classe]: (acc[l.classe] ?? 0) + 1 }),
  {},
);
const latest = linhas.find((l) => l.tag === "latest");
const igualALatest = latest
  ? linhas
      .filter(
        (l) => l.tag !== "latest" && l.digest && l.digest === latest.digest,
      )
      .map((l) => l.tag)
  : [];

if (COMO_JSON) {
  console.log(
    JSON.stringify(
      {
        repo: REPO,
        publico: meta ? !meta.is_private : null,
        pulls: meta?.pull_count ?? null,
        total: linhas.length,
        contagem,
        latestIgualA: igualALatest,
        tags: linhas,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`# Inventário ${REPO}`);
  console.log(
    `Público: ${meta ? (meta.is_private ? "NÃO (privado)" : "SIM") : "?"} | pulls: ${meta?.pull_count ?? "?"} | tags: ${linhas.length}`,
  );
  console.log(`Contagem: ${JSON.stringify(contagem)}`);
  console.log(
    `latest == ${igualALatest.join(", ") || "(nenhuma tag sha- com o mesmo digest)"}\n`,
  );
  console.log(
    "| tag | atualizada | digest | classe |\n| --- | --- | --- | --- |",
  );
  for (const l of linhas)
    console.log(`| ${l.tag} | ${l.atualizada} | ${l.digest} | ${l.classe} |`);
}
