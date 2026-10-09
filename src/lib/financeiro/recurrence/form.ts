/**
 * Formulário de despesa recorrente (F3) — estado, validação e payload, PUROS.
 *
 * Valores ficam como texto (mesmo padrão do FinanceiroForm: valor "1.500,00",
 * datas "YYYY-MM-DD" do BrDateInput). A validação usa os MESMOS schemas Zod da
 * API (F2) — limites de intervalo, datas e campos não são duplicados aqui.
 */

import { isValidDateKey } from "@/lib/datas";
import { parseMoneyInput } from "@/lib/money";
import type { RecurrenceFrequency } from "./schedule";
import type { RecurrenceDTO } from "./types";
import {
  createRecurrenceSchema,
  updateRecurrenceSchema,
  type RecurrenceCreateInput,
  type RecurrenceUpdateInput,
} from "./validation";
import type { RecurrencePreviewInput } from "./preview";

export interface RecurrenceFormValues {
  description: string;
  /** Texto digitado ("100,00"). */
  amount: string;
  category: string;
  paymentMethod: string;
  notes: string;
  frequency: RecurrenceFrequency;
  interval: string;
  /** "YYYY-MM-DD" | "". */
  startDate: string;
  endDate: string;
  /** MONTHLY/YEARLY. Na criação, vazio = dia da data de início. */
  dueDay: string;
  /** "0" = competência no mês do vencimento; "-1" = mês anterior. */
  competenceOffsetMonths: string;
}

export type RecurrenceFieldErrors = Partial<
  Record<keyof RecurrenceFormValues | "form", string>
>;

export const EMPTY_RECURRENCE_FORM: RecurrenceFormValues = {
  description: "",
  amount: "",
  category: "",
  paymentMethod: "",
  notes: "",
  frequency: "MONTHLY",
  interval: "1",
  startDate: "",
  endDate: "",
  dueDay: "",
  competenceOffsetMonths: "0",
};

/** Valor da regra no formato do campo de valor ("100,00"). */
export function amountToInput(amount: number): string {
  return amount.toFixed(2).replace(".", ",");
}

/** Formulário de edição a partir da regra salva. */
export function formValuesFrom(
  recurrence: RecurrenceDTO,
): RecurrenceFormValues {
  return {
    description: recurrence.description,
    amount: amountToInput(recurrence.amount),
    category: recurrence.category,
    paymentMethod: recurrence.paymentMethod ?? "",
    notes: recurrence.notes ?? "",
    frequency: recurrence.frequency,
    interval: String(recurrence.interval),
    startDate: recurrence.startDate,
    endDate: recurrence.endDate ?? "",
    dueDay: recurrence.dueDay ? String(recurrence.dueDay) : "",
    competenceOffsetMonths: String(recurrence.competenceOffsetMonths ?? 0),
  };
}

/** Issues do Zod (cliente ou resposta 400 da API) → erro por campo. */
export function issuesToFieldErrors(
  issues: ReadonlyArray<{ path?: ReadonlyArray<PropertyKey>; message: string }>,
): RecurrenceFieldErrors {
  const errors: RecurrenceFieldErrors = {};
  for (const issue of issues) {
    const key = issue.path?.[0];
    const field =
      typeof key === "string" && key in EMPTY_RECURRENCE_FORM
        ? (key as keyof RecurrenceFormValues)
        : "form";
    if (!errors[field]) errors[field] = issue.message;
  }
  return errors;
}

type Validated<T> =
  | { ok: true; data: T }
  | { ok: false; errors: RecurrenceFieldErrors };

/** Validação da criação com o schema da API. v1: sempre despesa. */
export function validateCreate(
  values: RecurrenceFormValues,
): Validated<RecurrenceCreateInput> {
  const parsed = createRecurrenceSchema.safeParse({
    type: "despesa",
    description: values.description,
    amount: values.amount,
    category: values.category,
    paymentMethod: values.paymentMethod || undefined,
    notes: values.notes || undefined,
    frequency: values.frequency,
    interval: values.interval,
    startDate: values.startDate,
    endDate: values.endDate || undefined,
    dueDay: createDueDayValue(values),
    competenceOffsetMonths:
      values.competenceOffsetMonths && values.competenceOffsetMonths !== "0"
        ? values.competenceOffsetMonths
        : undefined,
  });
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, errors: issuesToFieldErrors(parsed.error.issues) };
}

/** dueDay enviado na criação: nunca em WEEKLY (a API recusaria); vazio =
 * omitido (a API usa o dia da data de início). */
function createDueDayValue(values: RecurrenceFormValues): string | undefined {
  return values.frequency === "WEEKLY" ? undefined : values.dueDay || undefined;
}

/** Dia de vencimento PADRÃO exibido na criação: o dia da data de início
 * ("" enquanto a data não é válida). */
export function dueDayFromStart(startDate: string): string {
  return isValidDateKey(startDate)
    ? String(Number(startDate.slice(8, 10)))
    : "";
}

/**
 * Troca a data de início na criação. Enquanto o usuário não mexeu no dia de
 * vencimento, ele acompanha o dia do início (o padrão da API); depois de
 * editado, é preservado.
 */
export function withStartDate(
  values: RecurrenceFormValues,
  startDate: string,
  dueDayEdited: boolean,
): RecurrenceFormValues {
  return dueDayEdited
    ? { ...values, startDate }
    : { ...values, startDate, dueDay: dueDayFromStart(startDate) };
}

/**
 * PATCH só com o que mudou. Forma de pagamento/observações apagadas viram
 * `null` (limpa); frequência/intervalo/início só entram quando a regra ainda
 * não gerou nada (`structuralEditable`) — a API recusaria de qualquer forma.
 */
export function buildUpdatePayload(
  values: RecurrenceFormValues,
  original: RecurrenceDTO,
  structuralEditable: boolean,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (values.description.trim() !== original.description) {
    payload.description = values.description;
  }
  const amount = parseMoneyInput(values.amount || "");
  if (!(Number.isFinite(amount) && amount === original.amount)) {
    payload.amount = values.amount;
  }
  if (values.category !== original.category) payload.category = values.category;
  if ((values.paymentMethod || null) !== original.paymentMethod) {
    payload.paymentMethod = values.paymentMethod || null;
  }
  if ((values.notes.trim() || null) !== original.notes) {
    payload.notes = values.notes.trim() ? values.notes : null;
  }
  if (original.frequency !== "WEEKLY" && values.frequency !== "WEEKLY") {
    const dueDay = values.dueDay ? Number(values.dueDay) : null;
    if (dueDay !== original.dueDay) payload.dueDay = values.dueDay;
  }
  const offset = Number(values.competenceOffsetMonths || 0);
  if (offset !== (original.competenceOffsetMonths ?? 0)) {
    payload.competenceOffsetMonths = offset;
  }
  if (structuralEditable) {
    if (values.frequency !== original.frequency) {
      payload.frequency = values.frequency;
    }
    if (values.interval !== String(original.interval)) {
      payload.interval = values.interval;
    }
    if (values.startDate !== original.startDate) {
      payload.startDate = values.startDate;
    }
  }
  return payload;
}

/** Validação da edição com o schema da API (sem alteração = erro de form). */
export function validateUpdate(
  values: RecurrenceFormValues,
  original: RecurrenceDTO,
  structuralEditable: boolean,
): Validated<RecurrenceUpdateInput> {
  // Campo esvaziado não pode virar "sem alteração" (o schema parcial aceitaria).
  if (!values.amount.trim()) {
    return { ok: false, errors: { amount: "Informe um valor válido" } };
  }
  if (
    original.frequency !== "WEEKLY" &&
    values.frequency !== "WEEKLY" &&
    !values.dueDay.trim()
  ) {
    return {
      ok: false,
      errors: { dueDay: "Informe o dia de vencimento (1 a 31)" },
    };
  }
  const payload = buildUpdatePayload(values, original, structuralEditable);
  if (Object.keys(payload).length === 0) {
    return { ok: false, errors: { form: "Nenhuma alteração para salvar." } };
  }
  const parsed = updateRecurrenceSchema.safeParse(payload);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, errors: issuesToFieldErrors(parsed.error.issues) };
}

/** Entrada da prévia, ou `null` enquanto frequência/intervalo/início não
 * formam uma agenda válida (a prévia some em vez de mostrar algo errado). */
export function previewInputFrom(
  values: RecurrenceFormValues,
): RecurrencePreviewInput | null {
  const interval = Number(values.interval);
  if (!Number.isInteger(interval) || interval < 1) return null;
  if (!isValidDateKey(values.startDate)) return null;
  const endDate = isValidDateKey(values.endDate) ? values.endDate : null;
  // Mesmo schema da API: limites de intervalo, faixa de datas e dia de
  // vencimento (1–31) da F2 — dia inválido esconde a prévia.
  const check = createRecurrenceSchema.safeParse({
    description: "prévia",
    amount: 1,
    category: "prévia",
    frequency: values.frequency,
    interval,
    startDate: values.startDate,
    ...(endDate ? { endDate } : {}),
    dueDay: createDueDayValue(values),
  });
  if (!check.success) return null;
  return {
    frequency: values.frequency,
    interval,
    startDate: values.startDate,
    endDate,
    dueDay: check.data.dueDay ?? null,
  };
}
