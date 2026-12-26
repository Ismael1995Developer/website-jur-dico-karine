/**
 * Regras de correção do conteúdo dos posts (Markdown gravado no banco).
 * Funções puras: recebem o texto e devolvem o texto corrigido mais a lista
 * do que mudou, para o script mostrar no dry-run antes de gravar.
 *
 * Usadas por prisma/data-fixes/blog/corrigir-posts.ts.
 */

export interface ResultadoCorrecao {
  conteudo: string;
  mudancas: string[];
}

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/* ----------------------------- Preços e descontos ---------------------------- */

const LINHA_DE_PRECO =
  /R\$\s?\d|\b\d{1,3}\s?%\s+(no|do|de|em)\s+(valor|preço|desconto)|\bdesconto\b|a partir de r\$/i;

/**
 * Remove menções a valores, preços e descontos (Provimento 205/2021, art. 3º,
 * I). Tira a seção inteira "Custo-Benefício"/"Investimento"/"Valores" (até o
 * próximo título do mesmo nível) e, no resto do texto, as linhas com R$,
 * percentuais de economia ou desconto.
 */
export function removerPrecos(conteudo: string): ResultadoCorrecao {
  const mudancas: string[] = [];
  const linhas = conteudo.split("\n");
  const saida: string[] = [];

  let pulandoNivel = 0;
  for (const linha of linhas) {
    const titulo = /^(#{1,6})\s+(.*)$/.exec(linha);
    if (pulandoNivel > 0) {
      if (titulo && titulo[1].length <= pulandoNivel) {
        pulandoNivel = 0;
      } else {
        if (linha.trim())
          mudancas.push(`removida (seção de valores): ${linha.trim()}`);
        continue;
      }
    }
    if (
      titulo &&
      /custo[- ]benef|\b(investimento|valores|pre[cç]os?)\b/i.test(
        normalizar(titulo[2]),
      )
    ) {
      pulandoNivel = titulo[1].length;
      mudancas.push(`removida seção: ${linha.trim()}`);
      continue;
    }
    if (LINHA_DE_PRECO.test(linha)) {
      mudancas.push(`removida linha com valor: ${linha.trim()}`);
      continue;
    }
    saida.push(linha);
  }

  return { conteudo: compactarLinhasVazias(saida.join("\n")), mudancas };
}

/* ------------------------------- <h1> no corpo ------------------------------- */

/**
 * A página do post já tem o <h1> com o título. Remove o "# Título" repetido
 * no início do corpo e rebaixa os demais "# " (e <h1> em HTML) para "## ".
 */
export function removerH1Duplicado(
  conteudo: string,
  tituloDoPost: string,
): ResultadoCorrecao {
  const mudancas: string[] = [];
  const linhas = conteudo.split("\n");
  const primeira = linhas.findIndex((l) => l.trim() !== "");

  if (primeira >= 0) {
    const h1 = /^#\s+(.*)$/.exec(linhas[primeira].trim());
    if (h1 && normalizar(h1[1]) === normalizar(tituloDoPost)) {
      mudancas.push(`removido título repetido: ${linhas[primeira].trim()}`);
      linhas.splice(primeira, 1);
    }
  }

  const saida = linhas.map((linha) => {
    if (/^#\s+/.test(linha)) {
      mudancas.push(`# → ##: ${linha.trim()}`);
      return linha.replace(/^#\s+/, "## ");
    }
    return linha;
  });

  let texto = saida.join("\n");
  texto = texto.replace(
    /<h1(\s[^>]*)?>([\s\S]*?)<\/h1>/gi,
    (_m, attrs = "", inner) => {
      mudancas.push(`<h1> → <h2>: ${String(inner).trim()}`);
      return `<h2${attrs}>${inner}</h2>`;
    },
  );

  return { conteudo: compactarLinhasVazias(texto), mudancas };
}

/* ------------------------- Subtítulos gravados como <p> ------------------------ */

function pareceSubtitulo(texto: string): boolean {
  const t = texto.trim();
  if (t.length < 3 || t.length > 90) return false;
  if (/^(#|[-*+>|]|\d+[.)]\s|!\[|\[)/.test(t)) return false;
  if (/[.,;:]$/.test(t)) return false;
  // Frase longa sem cara de título (muitas palavras minúsculas seguidas).
  return t.split(/\s+/).length <= 14;
}

function semNegritoTotal(texto: string): string {
  const m = /^(\*\*|__)(.+)\1$/.exec(texto.trim());
  return m ? m[2].trim() : texto.trim();
}

/**
 * Converte em "## " os subtítulos que foram gravados como parágrafo comum:
 * bloco de uma linha só, curto, sem pontuação final (pergunta vale), seguido
 * de um parágrafo de texto. Também trata <p>Subtítulo</p> em HTML.
 * Heurística: revise o dry-run antes de aplicar.
 */
export function subtitulosParaH2(conteudo: string): ResultadoCorrecao {
  const mudancas: string[] = [];
  const blocos = conteudo.split(/\n{2,}/);

  const saida = blocos.map((bloco, i) => {
    const proximo = blocos[i + 1]?.trim() ?? "";
    const temTextoDepois =
      proximo.length > 0 &&
      !/^#/.test(proximo) &&
      proximo.length > bloco.trim().length;

    const html = /^<p>(?:<(strong|b)>)?([^<]+?)(?:<\/\1>)?<\/p>$/i.exec(
      bloco.trim(),
    );
    if (html && temTextoDepois && pareceSubtitulo(html[2])) {
      mudancas.push(`<p> → ##: ${html[2].trim()}`);
      return `## ${html[2].trim()}`;
    }

    if (bloco.includes("\n") || !temTextoDepois) return bloco;
    const texto = semNegritoTotal(bloco);
    if (!pareceSubtitulo(texto)) return bloco;
    mudancas.push(`parágrafo → ##: ${texto}`);
    return `## ${texto}`;
  });

  return { conteudo: saida.join("\n\n"), mudancas };
}

function compactarLinhasVazias(texto: string): string {
  return texto.replace(/\n{3,}/g, "\n\n");
}
