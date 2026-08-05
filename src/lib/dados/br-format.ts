/**
 * Datas e valores monetários no formato brasileiro, lidos de uma célula do
 * Excel. O `exceljs` já entrega `Date` para células formatadas como data —
 * este módulo cobre também o caso de texto solto ("05/08/2026") e valores
 * numéricos crus, e evita a armadilha 01/02 (dia/mês) vs. interpretação
 * internacional (mês/dia) tratando tudo como dd/mm/aaaa, nunca via
 * `new Date(string)`.
 */
import { parseMoneyInput } from "@/lib/money";

const BR_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function dateOnlyUTC(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day, 12, 0, 0));
}

/** Serial de data do Excel (dias desde 1899-12-30) → Date (meio-dia UTC). */
function fromExcelSerial(serial: number): Date {
  const ms = Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000;
  const d = new Date(ms);
  return dateOnlyUTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Converte o valor bruto de uma célula (Date | number | string) para Date, ou `null` se vazio/inválido. */
export function parseBrDateCell(value: unknown): Date | null {
  if (value == null || value === "") return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // exceljs entrega células de data como Date construído em UTC (Excel não
    // tem fuso horário) — usar os getters locais aqui deslocaria o dia em
    // qualquer servidor com fuso atrás de UTC (ex.: America/Sao_Paulo).
    return dateOnlyUTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
    );
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return fromExcelSerial(value);
  }

  const text = String(value).trim();
  if (!text) return null;
  const match = BR_DATE_RE.exec(text);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = dateOnlyUTC(year, month - 1, day);
  // Rejeita datas que "estouram" o mês (32/01, 31/02 etc.) em vez de
  // deixar o JS rolar para o mês seguinte silenciosamente.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/** dd/mm/aaaa (ou Date/serial) → "YYYY-MM-DD", formato usado pelos schemas Zod de data-string (ex.: Client.birthDate). */
export function parseBrDateToDateKey(value: unknown): string | null {
  const date = parseBrDateCell(value);
  if (!date) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Date | "YYYY-MM-DD" | ISO → "dd/mm/aaaa" para exportação. */
export function formatBrDate(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/** Valor bruto de uma célula (number | string "R$ 1.234,56" | "1234.56") → number, ou `null` se vazio/inválido. */
export function parseMoneyCell(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value).trim();
  if (!text) return null;
  const cleaned = text.replace(/^R\$\s*/i, "");
  const parsed = parseMoneyInput(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Célula de texto/número → string trimada, ou `undefined` se vazia (nunca ""). */
export function parseTextCell(value: unknown): string | undefined {
  if (value == null) return undefined;
  const text = String(value).trim();
  return text === "" ? undefined : text;
}

/** Célula → só dígitos (CPF/CNPJ/telefone/CEP/nº de processo), ou `undefined` se vazia. */
export function parseDigitsCell(value: unknown): string | undefined {
  const text = parseTextCell(value);
  if (text === undefined) return undefined;
  const digits = text.replace(/\D/g, "");
  return digits === "" ? undefined : digits;
}

/** Célula → inteiro, ou `undefined` se vazia/ inválida. */
export function parseIntCell(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

/** Célula → boolean. Aceita sim/não, verdadeiro/falso, 1/0, true/false. */
export function parseBooleanCell(value: unknown): boolean | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value === "boolean") return value;
  const text = String(value).trim().toLowerCase();
  if (["sim", "s", "true", "verdadeiro", "1", "x"].includes(text)) return true;
  if (["não", "nao", "n", "false", "falso", "0"].includes(text)) return false;
  return undefined;
}

export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .trim();
}

/**
 * Resolve uma célula (que pode conter o `value` técnico ou o `label`
 * exibido no dropdown) para o `value` técnico esperado pelo sistema.
 * Comparação sem acento/caixa e tratando "_"/"-" como espaço, para casar
 * "Em andamento" com "em_andamento" e variações de digitação.
 */
export function resolveLabeledCell(
  value: unknown,
  options: { value: string; label: string }[],
): string | undefined {
  const text = parseTextCell(value);
  if (text === undefined) return undefined;
  const norm = normalizeForMatch(text);
  const hit = options.find(
    (o) =>
      normalizeForMatch(o.value) === norm ||
      normalizeForMatch(o.label) === norm,
  );
  return hit?.value;
}
