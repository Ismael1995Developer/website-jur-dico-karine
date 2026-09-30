import { z } from "zod";
import { parseMoneyInput } from "@/lib/money";
import { dateOnlyKey } from "@/lib/datas";
import { PARTICIPATION_TYPES } from "./types";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const money = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().positive("Informe um valor maior que zero"),
);

const percentage = z.preprocess(
  (value) => (typeof value === "string" ? parseMoneyInput(value) : value),
  z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
);

export const createLawyerSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do advogado").max(180),
  oab: optionalText(40),
  email: z.preprocess(
    emptyToUndefined,
    z.string().trim().email("E-mail inválido").max(180).optional(),
  ),
  phone: optionalText(40),
  notes: optionalText(2000),
});

export const updateLawyerSchema = createLawyerSchema.partial().extend({
  active: z.boolean().optional(),
});

export const createPartnerLawyerSchema = z
  .object({
    lawyerId: z.coerce.number().int().positive("Selecione o advogado parceiro"),
    participationType: z.enum(PARTICIPATION_TYPES),
    percentage: percentage.optional(),
    fixedAmount: money.optional(),
    includeSuccumbency: z.boolean().default(false),
    agreementDate: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .refine((v) => dateOnlyKey(v) !== null, "Data inválida")
        .optional(),
    ),
    notes: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (value.participationType === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo de participação",
      });
    }
    if (value.participationType !== "fixo" && value.percentage === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["percentage"],
        message: "Informe o percentual de participação",
      });
    }
  });

export const updatePartnerLawyerSchema = z
  .object({
    participationType: z.enum(PARTICIPATION_TYPES).optional(),
    percentage: percentage.optional(),
    fixedAmount: money.optional(),
    includeSuccumbency: z.boolean().optional(),
    agreementDate: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .refine((v) => dateOnlyKey(v) !== null, "Data inválida")
        .optional(),
    ),
    notes: optionalText(2000),
  })
  .partial();

export type LawyerCreateInput = z.infer<typeof createLawyerSchema>;
export type LawyerUpdateInput = z.infer<typeof updateLawyerSchema>;
export type PartnerLawyerCreateInput = z.infer<
  typeof createPartnerLawyerSchema
>;
export type PartnerLawyerUpdateInput = z.infer<
  typeof updatePartnerLawyerSchema
>;
