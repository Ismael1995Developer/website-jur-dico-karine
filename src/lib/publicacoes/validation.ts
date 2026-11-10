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
  decision: z.enum(["accept", "reject"]),
});

/** PUT /api/painel/integracoes/sij — mapa categoria → key da etapa. */
export const kanbanRulesSchema = z.object({
  rules: z.partialRecord(
    z.enum(PUBLICATION_CATEGORIES),
    z.string().trim().min(1).max(64),
  ),
});

export const listPublicationsQuerySchema = z.object({
  status: z
    .enum(["ABERTAS", "NOVA", "VINCULADA", "TRATADA", "DESCARTADA"])
    .optional(),
  processId: z.coerce.number().int().positive().optional(),
  category: z.enum(PUBLICATION_CATEGORIES).optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
