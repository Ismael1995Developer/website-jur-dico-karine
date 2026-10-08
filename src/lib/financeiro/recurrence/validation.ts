/**
 * Schemas (Zod) das despesas recorrentes (F2) — fonte única para a API e o
 * repositório. Datas chegam como dia civil "YYYY-MM-DD" (BrDateInput).
 *
 * v1: somente despesa. `status` não é campo editável — muda só pelas ações
 * pausar/reativar/encerrar. `frequency`/`interval`/`startDate` só mudam
 * enquanto a regra não gerou nenhum lançamento (regra do repositório).
 */

import { z } from "zod";
import { isValidDateKey } from "@/lib/datas";
import { optMethod, optStr, toMoney } from "../validation";
import {
  MAX_RECURRENCE_INTERVAL,
  RECURRENCE_FREQUENCIES,
  type RecurrenceFrequency,
} from "./schedule";

/** Faixa aceita para âncora/fim — barra datas absurdas (ano 1000, 9999). */
const MIN_DATE = "2000-01-01";
const MAX_DATE = "2100-12-31";

const dateKey = (msg: string) =>
  z
    .string({ error: msg })
    .trim()
    .refine(isValidDateKey, "Data inválida (use AAAA-MM-DD)")
    .refine((v) => v >= MIN_DATE && v <= MAX_DATE, "Data fora do intervalo");

const intField = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), schema);

const DUE_DAY_RANGE = "Dia de vencimento entre 1 e 31";
const dueDayNumber = z
  .number()
  .int(DUE_DAY_RANGE)
  .min(1, DUE_DAY_RANGE)
  .max(31, DUE_DAY_RANGE);

export const createRecurrenceSchema = z
  .object({
    type: z
      .literal("despesa", {
        error: "Nesta versão, só despesas podem ser recorrentes",
      })
      .default("despesa"),
    description: z.string().trim().min(2, "Informe a descrição").max(255),
    amount: z.preprocess(
      toMoney,
      z
        .number({ error: "Informe um valor válido" })
        .positive("Informe um valor válido"),
    ),
    category: z.string().trim().min(1, "Informe a categoria").max(60),
    paymentMethod: optMethod,
    notes: optStr(2000),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: intField(z.number().int().min(1, "Intervalo mínimo: 1")).default(
      1,
    ),
    startDate: dateKey("Informe a data de início"),
    endDate: z.preprocess(
      (v) => (v === "" || v == null ? undefined : v),
      dateKey("Data final inválida").optional(),
    ),
    /** MONTHLY/YEARLY: omitido = dia da data de início. WEEKLY: não aceito.
     * `optional` DENTRO do preprocess: "" e null (campo vazio) também omitem. */
    dueDay: intField(dueDayNumber.optional()),
  })
  .strict()
  .superRefine((value, ctx) => {
    const intervalError = validateIntervalFor(value.frequency, value.interval);
    if (intervalError) {
      ctx.addIssue({
        code: "custom",
        path: ["interval"],
        message: intervalError,
      });
    }
    if (value.frequency === "WEEKLY" && value.dueDay !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["dueDay"],
        message: "Recorrência semanal não tem dia de vencimento",
      });
    }
    if (value.endDate && value.endDate < value.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "A data final não pode ser anterior ao início",
      });
    }
  });

export const RECURRENCE_APPLY_TO = ["future", "current_and_future"] as const;
export type RecurrenceApplyTo = (typeof RECURRENCE_APPLY_TO)[number];

/** `null` em paymentMethod/notes limpa o campo; ausente = não altera. */
export const updateRecurrenceSchema = z
  .object({
    description: z.string().trim().min(2, "Informe a descrição").max(255),
    amount: z.preprocess(
      toMoney,
      z.number().positive("Informe um valor válido"),
    ),
    category: z.string().trim().min(1, "Informe a categoria").max(60),
    paymentMethod: z.union([z.null(), optMethod]),
    notes: z.union([z.null(), optStr(2000)]),
    dueDay: intField(dueDayNumber),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: intField(z.number().int().min(1, "Intervalo mínimo: 1")),
    startDate: dateKey("Informe a data de início"),
    /** Até onde a edição propaga: só meses futuros (padrão) ou também o
     * mês atual, se ainda em aberto. Pagos e passados nunca mudam. */
    applyTo: z.enum(RECURRENCE_APPLY_TO),
  })
  .partial()
  .strict()
  .refine(
    (value) => Object.keys(value).some((key) => key !== "applyTo"),
    "Nada para alterar",
  );

export type RecurrenceCreateInput = z.infer<typeof createRecurrenceSchema>;
export type RecurrenceUpdateInput = z.infer<typeof updateRecurrenceSchema>;

/** Validação combinada (estado atual + alteração) — usada pelo repositório
 * depois de mesclar a regra com o PATCH. */
export function validateIntervalFor(
  frequency: RecurrenceFrequency,
  interval: number,
): string | null {
  const max = MAX_RECURRENCE_INTERVAL[frequency];
  return interval >= 1 && interval <= max
    ? null
    : `Intervalo máximo para esta frequência: ${max}`;
}
