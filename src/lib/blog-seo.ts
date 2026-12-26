/**
 * Regras de SEO dos posts do blog (funções puras, testadas).
 *
 * - <title> até 60 caracteres: "Título | Dra. Karine Paulino" quando cabe;
 *   senão só o título, cortado em palavra inteira.
 * - <meta description> entre 135 e 155 caracteres: o resumo do post, cortado
 *   em palavra inteira se passar de 155, ou completado com a assinatura se
 *   ficar abaixo de 135.
 */

export const SUFIXO_TITULO_POST = " | Dra. Karine Paulino";
export const TITULO_MAX = 60;
/** Título sem sufixo é aceito até aqui antes de cortar (Google mostra ~600 px). */
export const TITULO_MAX_SEM_SUFIXO = 65;
export const DESCRICAO_MIN = 135;
export const DESCRICAO_MAX = 155;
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
  return cortarEmPalavra(limpo, TITULO_MAX);
}

export function descricaoSeoPost(resumo: string): string {
  const limpo = normalizar(resumo);
  if (limpo.length > DESCRICAO_MAX)
    return cortarEmPalavra(limpo, DESCRICAO_MAX);
  if (limpo.length >= DESCRICAO_MIN) return limpo;

  const comPonto = /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
  for (const assinatura of ASSINATURAS) {
    const completo = `${comPonto} ${assinatura}`;
    if (completo.length <= DESCRICAO_MAX) return completo;
  }
  return comPonto;
}
