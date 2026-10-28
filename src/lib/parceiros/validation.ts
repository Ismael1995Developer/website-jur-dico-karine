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

const lawyerFields = {
  name: z.string().trim().min(2, "Informe o nome do advogado").max(180),
  oab: optionalText(40),
  email: z.preprocess(
    emptyToUndefined,
    z.string().trim().email("E-mail inválido").max(180).optional(),
  ),
  phone: optionalText(40),
  notes: optionalText(2000),
  /** Percentual padrão do parceiro (ex.: Juliano 40, demais 50) — sugerido
   * ao vincular a um processo; `null` remove o padrão. */
  defaultPercentage: z.preprocess(
    emptyToUndefined,
    percentage.nullable().optional(),
  ),
  defaultIncludeSuccumbency: z.boolean().optional(),
};

export const createLawyerSchema = z.object(lawyerFields).strict();

export const updateLawyerSchema = z
  .object(lawyerFields)
  .partial()
  .extend({ active: z.boolean().optional() })
  .strict();

/** Percentual e sucumbência são opcionais aqui: sem eles, valem os padrões
 * do cadastro do advogado (resolvidos no repositório). */
export const createPartnerLawyerSchema = z
  .object({
    lawyerId: z.coerce.number().int().positive("Selecione o advogado parceiro"),
    participationType: z.enum(PARTICIPATION_TYPES),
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
  .strict()
  .superRefine((value, ctx) => {
    if (value.participationType === "fixo" && value.fixedAmount === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedAmount"],
        message: "Informe o valor fixo de participação",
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
    /** Motivo obrigatório para mudar a regra de um vínculo que já tem
     * parcelas recebidas ou repasses (409 PARTNER_HISTORY_LOCKED). */
    historyRewriteReason: z
      .string()
      .trim()
      .min(10, "Descreva o motivo da correção (mínimo de 10 caracteres)")
      .max(500)
      .optional(),
  })
  .strict();

export type LawyerCreateInput = z.infer<typeof createLawyerSchema>;
export type LawyerUpdateInput = z.infer<typeof updateLawyerSchema>;
export type PartnerLawyerCreateInput = z.infer<
  typeof createPartnerLawyerSchema
>;
export type PartnerLawyerUpdateInput = z.infer<
  typeof updatePartnerLawyerSchema
>;
