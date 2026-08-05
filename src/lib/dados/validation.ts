/** Schemas Zod dos payloads das rotas do assistente de importação/exportação. */
import { z } from "zod";
import { EMPTY_CELL_POLICIES, IMPORT_MODES } from "./types";

export const mapearBodySchema = z.object({
  mapping: z.record(z.string(), z.string().nullable()),
  mode: z.enum(IMPORT_MODES),
  emptyCellPolicy: z.enum(EMPTY_CELL_POLICIES).default("IGNORE"),
  confirmClearEmptyFields: z.boolean().optional(),
});
export type MapearBody = z.infer<typeof mapearBodySchema>;

export const exportarBodySchema = z.object({
  q: z.string().trim().max(200).optional(),
  type: z.string().trim().max(40).optional(),
  status: z.string().trim().max(40).optional(),
  area: z.string().trim().max(80).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  responsibleId: z.coerce.number().int().positive().optional(),
  createdFrom: z.string().optional(),
  createdTo: z.string().optional(),
  ids: z.array(z.coerce.number().int().positive()).optional(),
  columns: z.array(z.string()).optional(),
});
export type ExportarBody = z.infer<typeof exportarBodySchema>;

export const fullImportConfirmSchema = z.object({
  blockOnAnyError: z.boolean().default(true),
});
