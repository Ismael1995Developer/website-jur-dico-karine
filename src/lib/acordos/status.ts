import { isPartialPayment } from "@/lib/financeiro/entry-status";

export const AGREEMENT_STATUSES = [
  "previsto",
  "pendente",
  "parcial",
  "pago",
  "atrasado",
  "cancelado",
] as const;

export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];

function dateKey(date: Date): string {
  // eslint-disable-next-line no-restricted-syntax -- técnico: chave YYYY-MM-DD do dia em São Paulo para o status da parcela, não é data exibida.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

type Money = number | { toString(): string } | null;

/** `amounts` informado: baixa com valor pago menor que o da parcela é
 * "parcial" (mesma regra do Financeiro — `computeEntryStatus`). */
export function computeAgreementStatus(
  dueDate: Date,
  paidAt: Date | null,
  canceledAt: Date | null,
  now = new Date(),
  amounts?: { amount: Money; paidAmount: Money },
): AgreementStatus {
  if (canceledAt) return "cancelado";
  if (paidAt) {
    return amounts &&
      isPartialPayment(amounts.amount, paidAt, amounts.paidAmount)
      ? "parcial"
      : "pago";
  }

  const due = dateKey(dueDate);
  const today = dateKey(now);
  if (due < today) return "atrasado";
  if (due === today) return "pendente";
  return "previsto";
}

export const AGREEMENT_AGGREGATE_STATUSES = [
  "pendente",
  "em_andamento",
  "parcial",
  "quitado",
  "atrasado",
  "cancelado",
] as const;

export type AgreementAggregateStatus =
  (typeof AGREEMENT_AGGREGATE_STATUSES)[number];

/**
 * Status do acordo inteiro, derivado do status de cada parcela (via
 * `computeAgreementStatus`). Parcelas canceladas são ignoradas na agregação
 * — só viram "cancelado" se TODAS as parcelas do acordo estiverem canceladas.
 *
 * Não confundir com `AgreementStatus` (por parcela): aqui "pendente" quer
 * dizer "nenhuma parcela paga e nenhuma atrasada", o que inclui parcelas
 * individualmente "previsto" ou "pendente". "parcial" = alguma parcela
 * recebida em parte (saldo em aberto) e nenhuma atrasada — nunca "quitado".
 */
export function computeAgreementAggregateStatus(
  installmentStatuses: AgreementStatus[],
): AgreementAggregateStatus {
  const active = installmentStatuses.filter((status) => status !== "cancelado");
  if (active.length === 0) return "cancelado";

  if (active.some((status) => status === "atrasado")) return "atrasado";
  if (active.some((status) => status === "parcial")) return "parcial";

  const paidCount = active.filter((status) => status === "pago").length;
  if (paidCount === active.length) return "quitado";
  if (paidCount === 0) return "pendente";
  return "em_andamento";
}

export function parseBrazilDate(value: string): Date {
  const date = value.slice(0, 10);
  return new Date(`${date}T12:00:00-03:00`);
}

export type AgreementFrequency = "weekly" | "fortnightly" | "monthly";

function addMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function installmentDueDate(
  firstDueDate: string,
  installmentIndex: number,
  frequency: AgreementFrequency,
): Date {
  const first = parseBrazilDate(firstDueDate);
  if (frequency === "monthly") return addMonthsClamped(first, installmentIndex);
  const days = frequency === "weekly" ? 7 : 14;
  const result = new Date(first);
  result.setUTCDate(result.getUTCDate() + installmentIndex * days);
  return result;
}

export interface UniformInstallmentDraft {
  dueDate: string;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
}

/** Gera um plano de parcelas iguais (mesmo valor, vencimentos regulares) —
 * usado como ponto de partida editável no formulário e pela importação em
 * massa (que não oferece personalização por parcela). */
export function buildUniformInstallments(
  count: number,
  amount: number,
  firstDueDate: string,
  frequency: AgreementFrequency,
): UniformInstallmentDraft[] {
  const total = Math.max(0, Math.floor(count));
  const result: UniformInstallmentDraft[] = [];
  for (let index = 0; index < total; index += 1) {
    result.push({
      dueDate: installmentDueDate(firstDueDate, index, frequency)
        .toISOString()
        .slice(0, 10),
      baseAmount: amount,
      adjustmentAmount: 0,
      discountAmount: 0,
    });
  }
  return result;
}
