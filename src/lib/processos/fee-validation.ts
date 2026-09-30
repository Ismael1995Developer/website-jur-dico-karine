import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";
import {
  FEE_KINDS,
  RECURRING_FREQUENCIES,
  SUCCUMBENCY_BASE_TYPES,
  SUCCUMBENCY_STATUSES,
} from "./fee-types";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const money = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().positive("Informe um valor maior que zero"),
);

const nonNegativeMoney = z.preprocess((value) => {
  const pre = emptyToUndefined(value);
  if (pre === undefined) return undefined;
  return typeof pre === "string" ? parseMoneyInput(pre) : pre;
}, z.number().min(0, "Valor inválido").optional());

// Incrementos sugeridos de 5 em 5 na UI; o backend aceita 0–100 livremente
// (o pedido permite digitação manual respeitando o intervalo).
const percentage = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
);

const optDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine((v) => dateOnlyKey(v) !== null, "Data inválida")
    .optional(),
);

export const createFeeConfigurationSchema = z
  .object({
    kind: z.enum(FEE_KINDS),
    percentage: percentage.optional(),
    fixedAmount: money.optional(),
    fixedPaymentPlan: z.enum(["avista", "parcelado", "com_entrada"]).optional(),
    recurringAmount: money.optional(),
    recurringFrequency: z.enum(RECURRING_FREQUENCIES).optional(),
    recurringStartDate: optDate,
    recurringEndDate: optDate,
    recurringOccurrences: z.coerce.number().int().positive().optional(),
    recurringDueDay: z.coerce.number().int().min(1).max(31).optional(),
    recurringAutoRenew: z.boolean().default(false),
    notes: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "percentual" && value.percentage === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["percentage"],
        message: "Informe o percentual sobre o valor da causa",
      });
    }
    if (value.kind === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo dos honorários",
      });
    }
    if (value.kind === "recorrente") {
      if (value.recurringAmount === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringAmount"],
          message: "Informe o valor da recorrência",
        });
      }
      if (!value.recurringFrequency) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringFrequency"],
          message: "Informe a periodicidade",
        });
      }
      if (!value.recurringStartDate) {
        ctx.addIssue({
          code: "custom",
          path: ["recurringStartDate"],
          message: "Informe a data inicial",
        });
      }
    }
  });

export const updateFeeConfigurationSchema = z.object({
  percentage: percentage.optional(),
  fixedAmount: money.optional(),
  fixedPaymentPlan: z.enum(["avista", "parcelado", "com_entrada"]).optional(),
  recurringAmount: money.optional(),
  recurringFrequency: z.enum(RECURRING_FREQUENCIES).optional(),
  recurringStartDate: optDate,
  recurringEndDate: optDate,
  recurringOccurrences: z.coerce.number().int().positive().optional(),
  recurringDueDay: z.coerce.number().int().min(1).max(31).optional(),
  recurringAutoRenew: z.boolean().optional(),
  notes: optionalText(2000),
  active: z.boolean().optional(),
});

export const succumbencyFeeSchema = z
  .object({
    hasProvision: z.boolean(),
    type: z.enum(["fixo", "percentual"]).optional(),
    fixedAmount: money.optional(),
    percentage: percentage.optional(),
    baseType: z.enum(SUCCUMBENCY_BASE_TYPES).optional(),
    manualBaseAmount: nonNegativeMoney,
    estimatedAmount: nonNegativeMoney,
    definedAmount: nonNegativeMoney,
    definedAt: optDate,
    status: z.enum(SUCCUMBENCY_STATUSES).default("nao_definido"),
    notes: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (!value.hasProvision) return;
    if (!value.type) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Selecione o tipo da sucumbência",
      });
      return;
    }
    if (value.type === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo da sucumbência",
      });
    }
    if (value.type === "percentual") {
      if (value.percentage === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["percentage"],
          message: "Informe o percentual da sucumbência",
        });
      }
      if (!value.baseType) {
        ctx.addIssue({
          code: "custom",
          path: ["baseType"],
          message:
            "Selecione a base de cálculo — não é assumido automaticamente",
        });
      }
      if (
        (value.baseType === "manual" ||
          value.baseType === "valor_condenacao") &&
        value.manualBaseAmount === undefined
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["manualBaseAmount"],
          message: "Informe o valor da base de cálculo",
        });
      }
    }
  });

export type FeeConfigurationCreateInput = z.infer<
  typeof createFeeConfigurationSchema
>;
export type FeeConfigurationUpdateInput = z.infer<
  typeof updateFeeConfigurationSchema
>;
export type SuccumbencyFeeInput = z.infer<typeof succumbencyFeeSchema>;
