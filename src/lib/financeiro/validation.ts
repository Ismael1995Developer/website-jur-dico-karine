/**
 * Schemas de validação (Zod) do módulo Financeiro — fonte única para API e
 * formulário. Campos vazios viram `undefined`; `installmentCount` > 1 indica
 * um título parcelado (o repositório gera as parcelas).
 */

import { z } from "zod";
import { ENTRY_TYPES, PAYMENT_METHODS } from "./types";
import { parseMoneyInput } from "@/lib/money";

const emptyToUndef = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

export const optStr = (max = 255) =>
  z.preprocess(emptyToUndef, z.string().trim().max(max).optional());

const optId = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const requiredDate = (msg: string) =>
  z.preprocess(
    (v) => (v == null ? "" : v),
    z
      .string()
      .min(1, msg)
      .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida"),
  );

const optDate = z.preprocess(
  emptyToUndef,
  z
    .string()
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Data inválida")
    .optional(),
);

export const toMoney = (v: unknown): unknown => {
  if (v === "" || v == null) return undefined;
  if (typeof v === "string") return parseMoneyInput(v);
  return v;
};

export const optMethod = z.preprocess(
  emptyToUndef,
  z.enum(PAYMENT_METHODS).optional(),
);

export const createEntrySchema = z
  .object({
    type: z.enum(ENTRY_TYPES),
    description: z.string().trim().min(2, "Informe a descrição").max(255),
    amount: z.preprocess(
      toMoney,
      z.number().positive("Informe um valor válido"),
    ),
    dueDate: requiredDate("Informe o vencimento"),
    category: optStr(60),
    paymentMethod: optMethod,
    /** Obrigatório só para receita — despesa administrativa (pró-labore,
     * aluguel, softwares…) não tem cliente vinculado (Épico 01). */
    clientId: optId,
    /** Só faz sentido junto de um cliente — validado no repositório. */
    processId: optId,
    notes: optStr(2000),
    /** > 1 gera um título parcelado a partir de `amount` (valor total). */
    installmentCount: z.preprocess(
      (v) => (v === "" || v == null ? undefined : Number(v)),
      z.number().int().min(1).max(120).optional(),
    ),
  })
  .superRefine((value, ctx) => {
    if (value.type === "receita" && !value.clientId) {
      ctx.addIssue({
        code: "custom",
        path: ["clientId"],
        message: "Selecione o cliente",
      });
    }
  });

export const updateEntrySchema = z
  .object({
    description: optStr(255),
    amount: z.preprocess(
      toMoney,
      z.number().positive("Informe um valor válido").optional(),
    ),
    dueDate: optDate,
    category: optStr(60),
    paymentMethod: optMethod,
    notes: optStr(2000),
    clientId: optId,
    processId: optId.nullable().optional(),
    paid: z.boolean().optional(),
    paidAt: optDate,
    paidAmount: z.preprocess(
      toMoney,
      z.number().positive("Informe o valor efetivamente pago").optional(),
    ),
    canceled: z.boolean().optional(),
    cancelReason: optStr(500),
  })
  .superRefine((value, ctx) => {
    if (value.paid === true && !value.paidAt) {
      ctx.addIssue({
        code: "custom",
        path: ["paidAt"],
        message: "Informe a data efetiva do pagamento",
      });
    }
    if (value.canceled === true && !value.cancelReason) {
      ctx.addIssue({
        code: "custom",
        path: ["cancelReason"],
        message: "Informe o motivo do cancelamento",
      });
    }
  });

export type EntryCreateInput = z.infer<typeof createEntrySchema>;
export type EntryUpdateInput = z.infer<typeof updateEntrySchema>;
