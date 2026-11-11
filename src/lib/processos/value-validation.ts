import { z } from "zod";
import { PROCESS_VALUE_KINDS } from "@/lib/publicacoes/values";

/** Valor em reais: "1234.56", "1234,56" ou "1.234,56" → "1234.56". */
const amount = z
  .string()
  .trim()
  .transform((value) =>
    value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value,
  )
  .refine((value) => /^\d{1,12}(\.\d{1,2})?$/.test(value), "Valor inválido")
  .refine((value) => Number(value) > 0, "O valor precisa ser maior que zero");

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
  .nullable()
  .optional();
const note = z.string().trim().max(1000).nullable().optional();

export const createProcessValueSchema = z.object({
  kind: z.enum(PROCESS_VALUE_KINDS),
  amount,
  referenceDate: dateKey,
  note,
});

export const updateProcessValueSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("confirm"),
    updateClaimValue: z.boolean().optional(),
  }),
  z.object({ action: z.literal("discard"), note }),
  z.object({ action: z.literal("reopen") }),
  z.object({
    action: z.literal("edit"),
    amount: amount.optional(),
    referenceDate: dateKey,
    note,
  }),
]);
