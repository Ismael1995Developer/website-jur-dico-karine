/**
 * Classificação automática de uma publicação judicial — função pura.
 *
 * Calibrada na amostra real do SIJ (docs/integrations/sij.md): as
 * notificações do TRT trazem cabeçalho padrão e expressões como
 * "intimado"/"citado" aparecem em quase todas, então palavra solta NÃO
 * classifica. Ordem: sinais estruturados (tipoComunicacao/tipoDocumento) →
 * frases específicas do texto → tipo do documento → genérico.
 *
 * É só uma pista para triagem e para as regras de sugestão do Kanban (sempre
 * aprovadas por uma pessoa) — nunca decide nada sozinha.
 */

import { normalizeForMatch } from "./text";

export const PUBLICATION_CATEGORIES = [
  "SIGILOSO",
  "DISTRIBUICAO",
  "ACORDO",
  "SENTENCA",
  "ACORDAO",
  "RECURSO",
  "LIQUIDACAO",
  "AUDIENCIA",
  "PERICIA",
  "ALVARA",
  "ARQUIVAMENTO",
  "DESPACHO_DECISAO",
  "ATO_ORDINATORIO",
  "INTIMACAO",
  "OUTRA",
] as const;

export type PublicationCategory = (typeof PUBLICATION_CATEGORIES)[number];

export const PUBLICATION_CATEGORY_LABELS: Record<PublicationCategory, string> =
  {
    SIGILOSO: "Processo sigiloso",
    DISTRIBUICAO: "Distribuição",
    ACORDO: "Acordo",
    SENTENCA: "Sentença",
    ACORDAO: "Acórdão",
    RECURSO: "Recurso",
    LIQUIDACAO: "Liquidação / cálculos",
    AUDIENCIA: "Audiência",
    PERICIA: "Perícia",
    ALVARA: "Alvará",
    ARQUIVAMENTO: "Arquivamento",
    DESPACHO_DECISAO: "Despacho/decisão",
    ATO_ORDINATORIO: "Ato ordinatório",
    INTIMACAO: "Intimação",
    OUTRA: "Outra",
  };

export function isPublicationCategory(
  value: unknown,
): value is PublicationCategory {
  return (
    typeof value === "string" &&
    (PUBLICATION_CATEGORIES as readonly string[]).includes(value)
  );
}

export interface ClassifyInput {
  tipoComunicacao?: string | null;
  tipoDocumento?: string | null;
  text: string;
}

/** Frases do texto, em ordem de prioridade (acordo antes de sentença: a
 * homologação vem numa sentença). */
const TEXT_RULES: Array<[PublicationCategory, RegExp]> = [
  [
    "ACORDO",
    /homolog[a-z]*\s+(o\s+|os\s+termos\s+do\s+)?acordo|acordo\s+(homologado|celebrado|firmado)/,
  ],
  [
    "SENTENCA",
    /ciencia\s+d[ao]\s+sentenca|julgo\s+(parcialmente\s+)?(im)?procedente|sentenca\s+(de\s+merito|proferida|publicada)/,
  ],
  ["ACORDAO", /\bacordao\b/],
  [
    "RECURSO",
    /interp(os|osto|osta|or)\s+(o\s+|a\s+)?(recurso|agravo|apelacao|embargos)|recurso\s+(ordinario|de\s+revista|inominado|especial|extraordinario)\s+(interposto|da\s+parte|do\s+reclamad|do\s+reclamant)|contrarrazo(es|ar)|embargos\s+de\s+declaracao\s+(opostos|interpostos)/,
  ],
  [
    "LIQUIDACAO",
    /liquidacao\s+de\s+sentenca|calculos\s+de\s+liquidacao|homolog[a-z]*\s+(os\s+)?calculos|impugnacao\s+aos\s+calculos|apresent[a-z]*\s+(os\s+)?calculos/,
  ],
  [
    "AUDIENCIA",
    /(designad[ao]|redesignad[ao]|mantid[ao])\s+(a\s+)?audiencia|audiencia\s+[a-z\s]{0,40}(designada|para\s+o\s+dia|no\s+dia)/,
  ],
  ["PERICIA", /laudo\s+pericial|\bpericia\b|\bperit[oa]\b/],
  ["ALVARA", /\balvara\b/],
  [
    "ARQUIVAMENTO",
    /arquivem-se|arquive-se|arquivamento\s+definitivo|remessa\s+ao\s+arquivo/,
  ],
];

export function classifyPublication(input: ClassifyInput): PublicationCategory {
  const tipoCom = normalizeForMatch(input.tipoComunicacao ?? "");
  const tipoDoc = normalizeForMatch(input.tipoDocumento ?? "");
  const text = normalizeForMatch(input.text);

  if (text.includes("processo sigiloso")) return "SIGILOSO";
  if (tipoCom.includes("distribuicao") || tipoDoc.includes("distribuicao")) {
    return "DISTRIBUICAO";
  }
  for (const [category, re] of TEXT_RULES) {
    if (re.test(text)) return category;
  }
  if (tipoDoc.includes("despacho") || tipoDoc.includes("decisao")) {
    return "DESPACHO_DECISAO";
  }
  if (tipoDoc.includes("ato ordinatorio")) return "ATO_ORDINATORIO";
  if (tipoCom.includes("intim")) return "INTIMACAO";
  return "OUTRA";
}
