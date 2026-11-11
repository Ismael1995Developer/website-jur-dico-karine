/**
 * Valores jurídicos citados no texto de uma publicação — função pura (Fase
 * E). Cada "R$ x" é classificado pela palavra-chave MAIS PRÓXIMA antes dele
 * (até 160 caracteres): valor da causa, condenação, acordo homologado,
 * liquidação/cálculos ou acordo. Valores de parcela, custas, honorários,
 * depósito recursal e multa NÃO entram (não são o valor do processo).
 *
 * O resultado só vira `ProcessValue` A_CONFERIR: nunca lançamento, acordo
 * ou pagamento. Quem confirma é a pessoa.
 */

import { normalizeForMatch } from "./text";

export const PROCESS_VALUE_KINDS = [
  "CAUSA",
  "CONDENACAO",
  "HOMOLOGADO",
  "LIQUIDADO",
  "ACORDO",
] as const;
export type ProcessValueKind = (typeof PROCESS_VALUE_KINDS)[number];

export const PROCESS_VALUE_KIND_LABELS: Record<ProcessValueKind, string> = {
  CAUSA: "Valor da causa",
  CONDENACAO: "Condenação",
  HOMOLOGADO: "Acordo homologado",
  LIQUIDADO: "Liquidação / cálculos",
  ACORDO: "Proposta de acordo",
};

export interface ExtractedValue {
  kind: ProcessValueKind;
  /** Decimal em texto, ponto como separador ("20000.00"). */
  amount: string;
  excerpt: string;
}

/** Ordem de desempate quando duas palavras terminam no mesmo ponto
 * ("homologo o acordo" contém "acordo"). */
const KIND_PATTERNS: Array<[ProcessValueKind, RegExp]> = [
  [
    "HOMOLOGADO",
    /homolog[a-z]*\s+(o\s+|os\s+termos\s+do\s+)?acordo|acordo\s+(homologado|celebrado\s+e\s+homologado)|importancia\s+transacionada/g,
  ],
  ["CAUSA", /valor\s+da\s+causa/g],
  ["CONDENACAO", /conden[a-z]*/g],
  ["LIQUIDADO", /liquidac[a-z]*|calculos/g],
  ["ACORDO", /acordo/g],
];

/** Logo antes do valor: não é o valor do processo. */
const EXCLUDE_BEFORE =
  /(parcelas?(\s+mensais|\s+iguais|\s+sucessivas)?(\s+e\s+\w+)?\s+(de|no\s+valor\s+de)|custas|honorarios|deposito\s+recursal|multa|emolumentos)[^.;]{0,40}$/;

/** Entre a palavra-chave e o valor: o valor é de outra coisa (ex.:
 * "condeno … honorários sucumbenciais (art. 791-A) … R$ 2.000,00" — caso
 * real; não é a condenação do processo). */
const EXCLUDE_BETWEEN =
  /honorari|sucumbenc|791-a|procurador|custas|deposito\s+recursal|multa|parcela|emolument|perit|pericia/;

const AMOUNT_RE = /r\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/g;
const WINDOW = 160;

function toDecimal(brl: string): string {
  return brl.replace(/\./g, "").replace(",", ".");
}

export function extractProcessValues(text: string): ExtractedValue[] {
  const normalized = normalizeForMatch(text);
  const found = new Map<string, ExtractedValue>();
  for (const match of normalized.matchAll(AMOUNT_RE)) {
    const index = match.index ?? 0;
    const before = normalized.slice(Math.max(0, index - WINDOW), index);
    if (EXCLUDE_BEFORE.test(before)) continue;
    let best: { kind: ProcessValueKind; end: number } | null = null;
    for (const [kind, pattern] of KIND_PATTERNS) {
      for (const hit of before.matchAll(pattern)) {
        const end = (hit.index ?? 0) + hit[0].length;
        // Estritamente maior: no empate vale a ordem de KIND_PATTERNS.
        if (!best || end > best.end) best = { kind, end };
      }
    }
    if (!best) continue;
    if (EXCLUDE_BETWEEN.test(before.slice(best.end))) continue;
    const amount = toDecimal(match[1]);
    if (Number(amount) <= 0) continue;
    const key = `${best.kind}:${amount}`;
    if (found.has(key)) continue;
    const start = Math.max(0, index - 80);
    const end = Math.min(text.length, index + match[0].length + 20);
    found.set(key, {
      kind: best.kind,
      amount,
      excerpt: `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`,
    });
  }
  return [...found.values()];
}
