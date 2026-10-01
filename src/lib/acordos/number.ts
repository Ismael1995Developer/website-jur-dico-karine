/**
 * Geração do número automático do acordo: ACD-AAMM-XXXXXX. Nunca digitado
 * pelo usuário — gerado no backend a cada tentativa de criação, com retry em
 * colisão (índice `@unique` em `Agreement.agreementNumber` garante a
 * integridade mesmo sob requisições simultâneas).
 */

// Sem caracteres ambíguos: O/0 e I/1 removidos.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SUFFIX_LENGTH = 6;

function randomSuffix(length = SUFFIX_LENGTH): string {
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return result;
}

function yearMonth(date: Date): string {
  // eslint-disable-next-line no-restricted-syntax -- técnico: AAMM do número do acordo (ex.: ACD-2609-…) em São Paulo, não é data exibida.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "2-digit",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "00";
  const month = parts.find((p) => p.type === "month")?.value ?? "00";
  return `${year}${month}`;
}

export function generateAgreementNumber(now = new Date()): string {
  return `ACD-${yearMonth(now)}-${randomSuffix()}`;
}
