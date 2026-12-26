/**
 * Regras de SEO dos posts do blog (funções puras, testadas).
 *
 * - <title>: "Título | Dra. Karine Paulino" quando cabe em 60 caracteres;
 *   senão o título inteiro, sem sufixo, até 80 caracteres. O Google mostra
 *   o que cabe na largura (~600 px), mas indexa o título todo: cortar com
 *   "…" só tira palavras. Acima de 80, corta em palavra inteira (até 70).
 * - <meta description> até 160 caracteres: o resumo inteiro quando cabe;
 *   se passar, termina na última frase completa (a partir de 110
 *   caracteres) e só em último caso corta em palavra com "…". Resumos
 *   abaixo de 135 são completados com a assinatura.
 */

export const SUFIXO_TITULO_POST = " | Dra. Karine Paulino";
export const TITULO_MAX = 60;
/** Título sem sufixo fica inteiro até aqui; acima, é cortado. */
export const TITULO_MAX_SEM_SUFIXO = 80;
/** Tamanho do corte quando o título passa de TITULO_MAX_SEM_SUFIXO. */
export const TITULO_CORTE = 70;
export const DESCRICAO_MIN = 135;
export const DESCRICAO_MAX = 160;
/** Ao encurtar a descrição, só termina em frase completa a partir daqui. */
const DESCRICAO_MIN_FRASE = 110;
/** Da mais longa para a mais curta: usa a primeira que leva à faixa 135–155. */
const ASSINATURAS = [
  "Artigo da Dra. Karine Paulino, OAB/RS 137.760.",
  "Dra. Karine Paulino, OAB/RS 137.760.",
  "Por Dra. Karine Paulino.",
  "OAB/RS 137.760.",
];
const PALAVRAS_DE_LIGACAO = new Set([
  "e",
  "ou",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "para",
  "com",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "por",
  "que",
  "sobre",
]);

function normalizar(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

/** Corta em palavra inteira sem passar de `max` (incluindo as reticências). */
export function cortarEmPalavra(texto: string, max: number): string {
  const limpo = normalizar(texto);
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max - 1);
  const ultimoEspaco = corte.lastIndexOf(" ");
  let base = ultimoEspaco > max * 0.6 ? corte.slice(0, ultimoEspaco) : corte;
  base = base.replace(/[\s,.;:–-]+$/, "");
  // Não terminar em "e", "de", "para"...: "Empregados e…" vira "Empregados…".
  let palavras = base.split(" ");
  while (
    palavras.length > 1 &&
    PALAVRAS_DE_LIGACAO.has(palavras[palavras.length - 1].toLowerCase())
  ) {
    palavras = palavras.slice(0, -1);
  }
  base = palavras.join(" ").replace(/[\s,.;:–-]+$/, "");
  return `${base}…`;
}

export function tituloSeoPost(titulo: string): string {
  const limpo = normalizar(titulo);
  if (limpo.length + SUFIXO_TITULO_POST.length <= TITULO_MAX) {
    return `${limpo}${SUFIXO_TITULO_POST}`;
  }
  if (limpo.length <= TITULO_MAX_SEM_SUFIXO) return limpo;
  return cortarEmPalavra(limpo, TITULO_CORTE);
}

/** Último fim de frase (". ", "! ", "? ") dentro de `max`, ou null. */
function cortarEmFrase(texto: string, max: number, min: number): string | null {
  const trecho = texto.slice(0, max + 1);
  let fim = -1;
  for (const m of trecho.matchAll(/[.!?](?=\s|$)/g)) {
    const pos = (m.index ?? 0) + 1;
    if (pos <= max) fim = pos;
  }
  return fim >= min ? texto.slice(0, fim) : null;
}

export function descricaoSeoPost(resumo: string): string {
  const limpo = normalizar(resumo);
  if (limpo.length > DESCRICAO_MAX) {
    return (
      cortarEmFrase(limpo, DESCRICAO_MAX, DESCRICAO_MIN_FRASE) ??
      cortarEmPalavra(limpo, DESCRICAO_MAX)
    );
  }
  if (limpo.length >= DESCRICAO_MIN) return limpo;

  const comPonto = /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
  for (const assinatura of ASSINATURAS) {
    const completo = `${comPonto} ${assinatura}`;
    if (completo.length <= DESCRICAO_MAX) return completo;
  }
  return comPonto;
}
