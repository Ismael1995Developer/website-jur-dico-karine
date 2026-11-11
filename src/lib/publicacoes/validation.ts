import { z } from "zod";
import { PUBLICATION_CATEGORIES } from "./classify";

const note = z.string().trim().max(2000).nullish();

/** PATCH /api/painel/publicacoes/[id] — uma operação de triagem por vez. */
export const publicationActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("link"),
    processId: z.number().int().positive(),
  }),
  z.object({ action: z.literal("unlink") }),
  z.object({ action: z.literal("handle"), note }),
  z.object({ action: z.literal("dismiss"), note }),
  z.object({ action: z.literal("reopen") }),
]);

/** POST /api/painel/publicacoes/sugestoes/[id] */
export const suggestionDecisionSchema = z.object({
  /** revert = desfazer um movimento automático (status APLICADA). */
  decision: z.enum(["accept", "reject", "revert"]),
});

/** PUT /api/painel/integracoes/sij — regras de UM fluxo (substitui). */
export const pipelineRulesSchema = z.object({
  pipelineId: z.number().int().positive(),
  rules: z
    .array(
      z.object({
        category: z.enum(PUBLICATION_CATEGORIES),
        targetStageId: z.number().int().positive().nullable(),
        mode: z.enum(["OBSERVAR", "SUGERIR", "AUTOMATICO"]),
      }),
    )
    .max(PUBLICATION_CATEGORIES.length)
    .refine(
      (rules) =>
        new Set(rules.map((rule) => rule.category)).size === rules.length,
      "Categoria repetida",
    ),
});

/** PATCH /api/painel/integracoes/sij — interruptores. */
export const automationSwitchesSchema = z
  .object({
    automationEnabled: z.boolean().optional(),
    syncPaused: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Nada a alterar");

export const listPublicationsQuerySchema = z.object({
  status: z
    .enum(["ABERTAS", "NOVA", "VINCULADA", "TRATADA", "DESCARTADA"])
    .optional(),
  processId: z.coerce.number().int().positive().optional(),
  category: z.enum(PUBLICATION_CATEGORIES).optional(),
  automatic: z
    .preprocess((value) => value === "1" || value === "true", z.boolean())
    .optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
