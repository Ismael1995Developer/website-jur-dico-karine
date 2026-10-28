/**
 * Parsing de valores monetários digitados pelo usuário. Aceita tanto o
 * formato BR ("1.500,00" — ponto de milhar, vírgula decimal) quanto o
 * simples ("1500" ou "1500.50"). Retorna NaN se não for parseável; quem
 * chama decide como tratar (Zod rejeita, UI mostra erro).
 */
export function parseMoneyInput(v: string): number {
  const s = v.trim();
  if (s.includes(",")) {
    return Number(s.replace(/\./g, "").replace(",", "."));
  }
  return Number(s);
}

/**
 * Normaliza texto colado (Ctrl+V, menu "Colar") num campo de moeda. Aceita
 * "1500", "1500,50", "1.500,50" e "R$ 1.500,50" — descarta tudo que não seja
 * dígito/ponto/vírgula e usa a mesma regra de `parseMoneyInput` (vírgula =
 * decimal). Retorna NaN se não houver nenhum dígito colado.
 */
export function parsePastedAmount(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return NaN;
  if (cleaned.includes(",")) {
    return parseMoneyInput(cleaned);
  }
  return Number(cleaned.replace(/\./g, ""));
}

/**
 * Converte um campo `Decimal` do Prisma (ou já `number`) para `number` puro,
 * usado na fronteira repositório -> DTO. Campos monetários são armazenados
 * como Decimal no banco (evita erro de arredondamento em disco); a partir daí
 * a aplicação trabalha com `number` normalmente, como já fazia antes.
 */
export function decimalToNumber(
  value: { toNumber(): number } | number | null | undefined,
): number {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export function decimalToNumberOrNull(
  value: { toNumber(): number } | number | null | undefined,
): number | null {
  if (value == null) return null;
  return typeof value === "number" ? value : value.toNumber();
}

/**
 * Soma valores em reais arredondando CADA parcela ao centavo (meio centavo
 * para cima) e somando em centavos inteiros: 0,10 + 0,20 = 0,30. É a regra da
 * Visão Geral do Financeiro (financeiro/overview.ts) — todo agregador de
 * dinheiro usa esta função para as telas não divergirem em centavos (a
 * participação percentual de parceiro gera fração de centavo por lançamento).
 */
export function sumMoney<T>(
  items: readonly T[],
  amountOf: (item: T) => number,
): number {
  const cents = items.reduce(
    (sum, item) => sum + Math.round(amountOf(item) * 100),
    0,
  );
  return cents / 100;
}
