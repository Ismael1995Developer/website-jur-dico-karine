import { z } from "zod";
import { ACTION_STAGE_COLORS } from "./constants";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const requiredId = (message: string) =>
  z.preprocess((value) => Number(value), z.number().int().positive(message));

const optionalId = z.preprocess(
  (value) => (value == null || value === "" ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida")
    .optional(),
);

export const ACTION_PRIORITIES = [
  "baixa",
  "normal",
  "alta",
  "urgente",
] as const;

const checklistItem = z.object({
  title: z.string().trim().min(1, "Descreva o item").max(255),
  completed: z.boolean().default(false),
  /** Obrigatório para concluir a etapa. Omitido = default do banco (true) na
   * criação, e "não mexer" na edição. */
  required: z.boolean().optional(),
});

/** Na edição, `id` identifica um item JÁ existente — atualizado no lugar,
 * preservando o id. Sem `id` é item novo (ou, para payloads antigos sem ids,
 * casado por título com um item existente — ver checklist-sync.ts). */
const checklistItemUpdate = checklistItem.extend({
  id: z.number().int().positive().optional(),
});

export const legalActionFiltersSchema = z.object({
  q: optionalText(120),
  clientId: optionalId,
  responsibleId: optionalId,
  stageId: optionalId,
  /** Pipeline (fluxo) exibido; ausente = todos (visão lista). */
  pipelineId: optionalId,
  /** Slug de área (mesmo vocabulário de Process.area). */
  area: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-z_]+$/)
    .optional(),
  actionType: optionalText(80),
  createdFrom: optionalDate,
  createdTo: optionalDate,
  dueFrom: optionalDate,
  dueTo: optionalDate,
  priority: z.enum(ACTION_PRIORITIES).optional(),
  overdue: z
    .preprocess((value) => value === "true" || value === true, z.boolean())
    .optional(),
  view: z.enum(["kanban", "list"]).default("kanban"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createLegalActionSchema = z.object({
  title: z.string().trim().min(2, "Informe o título").max(180),
  actionType: z.string().trim().min(2, "Informe o tipo da ação").max(80),
  clientId: requiredId("Selecione o cliente"),
  processId: optionalId,
  responsibleId: optionalId,
  stageId: optionalId,
  /** Pipeline da ação nova. Ausente = pela área do processo / tipo da ação.
   * Com `stageId`, a etapa manda (precisa ser deste pipeline). */
  pipelineId: optionalId,
  priority: z.enum(ACTION_PRIORITIES).default("normal"),
  contractSignedAt: optionalDate,
  dueDate: optionalDate,
  description: optionalText(4000),
  notes: optionalText(2000),
  checklist: z.array(checklistItem).max(50).default([]),
  documentIds: z.array(z.number().int().positive()).max(50).default([]),
});

export const updateLegalActionSchema = createLegalActionSchema
  .omit({ clientId: true, stageId: true, pipelineId: true })
  .partial()
  .extend({
    clientId: optionalId,
    processId: optionalId.nullable().optional(),
    responsibleId: optionalId.nullable().optional(),
    contractSignedAt: optionalDate.nullable().optional(),
    dueDate: optionalDate.nullable().optional(),
    description: optionalText(4000).nullable().optional(),
    notes: optionalText(2000).nullable().optional(),
    // Sem `.default()` de propósito: no Zod 4 o default do create sobrevive
    // ao `.partial()`, e um PATCH parcial (ex.: marcar um item do checklist
    // no detalhe) chegava com `priority: "normal"`/`documentIds: []`/
    // `checklist: []`, resetando a prioridade e desvinculando documentos.
    // Omitido agora = "não mexer".
    priority: z.enum(ACTION_PRIORITIES).optional(),
    documentIds: z.array(z.number().int().positive()).max(50).optional(),
    checklist: z.array(checklistItemUpdate).max(50).optional(),
    /** Remoção EXPLÍCITA (e lógica: a linha fica no histórico) de itens do
     * checklist — item ausente de `checklist` nunca é removido
     * implicitamente. Id já removido ou inexistente é ignorado (idempotente). */
    checklistRemovedIds: z
      .array(z.number().int().positive())
      .max(50)
      .optional(),
  });

export const moveLegalActionSchema = z.object({
  stageId: requiredId("Selecione a etapa"),
  /** Etapa em que o cliente VIU a ação. Se outra pessoa já a moveu, o
   * movimento é recusado (409) em vez de sobrescrever em silêncio. Opcional
   * para não quebrar chamadores antigos (API de agentes, scripts). */
  fromStageId: optionalId,
});

const stageName = z
  .string()
  .trim()
  .min(2, "O nome da etapa precisa de pelo menos 2 caracteres")
  .max(80, "Nome da etapa muito longo");

export const createLegalActionStageSchema = z.object({
  /** Pipeline da etapa. Ausente = Geral (compatível com chamadores antigos). */
  pipelineId: optionalId,
  name: stageName,
  /** Opcional: gerada a partir do nome quando ausente. */
  key: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[A-Z0-9_]+$/, "Use apenas letras maiúsculas, números e _")
    .optional(),
  color: z.enum(ACTION_STAGE_COLORS).default("gray"),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
  /** Índice (0 = primeira) entre as etapas ativas. Tem precedência sobre
   * `sortOrder` e renumera as demais. */
  position: z.coerce.number().int().min(0).max(1000).optional(),
  isClosing: z.boolean().optional(),
});

export const updateLegalActionStageSchema = z.object({
  name: stageName.optional(),
  color: z.enum(ACTION_STAGE_COLORS).optional(),
  isClosing: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
  active: z.boolean().optional(),
});

export const reorderLegalActionStagesSchema = z.object({
  /** Pipeline reordenado. Ausente = o da primeira etapa enviada. */
  pipelineId: optionalId,
  stageIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, "Etapa repetida"),
});

export const deleteLegalActionStageSchema = z.object({
  transferToStageId: optionalId,
});

/** Mudar a ação de pipeline. `stageId` obrigatório quando a etapa atual não
 * tem equivalente (mesma key) no destino. */
export const changeLegalActionPipelineSchema = z.object({
  pipelineId: requiredId("Selecione o pipeline"),
  stageId: optionalId,
  fromStageId: optionalId,
});

const pipelineName = z
  .string()
  .trim()
  .min(2, "O nome do pipeline precisa de pelo menos 2 caracteres")
  .max(80, "Nome do pipeline muito longo");
const pipelineArea = z
  .string()
  .trim()
  .max(40)
  .regex(/^[a-z_]+$/, "Área inválida");

export const createLegalActionPipelineSchema = z.object({
  name: pipelineName,
  area: pipelineArea.nullable().optional(),
  kind: z
    .enum(["JUDICIAL", "ADMINISTRATIVO", "PRE_PROCESSUAL"])
    .default("JUDICIAL"),
  isDefaultForArea: z.boolean().default(false),
});

export const updateLegalActionPipelineSchema = z.object({
  name: pipelineName.optional(),
  area: pipelineArea.nullable().optional(),
  kind: z.enum(["JUDICIAL", "ADMINISTRATIVO", "PRE_PROCESSUAL"]).optional(),
  isDefaultForArea: z.boolean().optional(),
  active: z.boolean().optional(),
});

export const reorderLegalActionPipelinesSchema = z.object({
  pipelineIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, "Pipeline repetido"),
});

export type LegalActionFilters = z.infer<typeof legalActionFiltersSchema>;
export type LegalActionCreateInput = z.infer<typeof createLegalActionSchema>;
export type LegalActionUpdateInput = z.infer<typeof updateLegalActionSchema>;
export type LegalActionChecklistItemInput = z.infer<typeof checklistItemUpdate>;
export type LegalActionStageCreateInput = z.infer<
  typeof createLegalActionStageSchema
>;
export type LegalActionStageUpdateInput = z.infer<
  typeof updateLegalActionStageSchema
>;
export type LegalActionPipelineCreateInput = z.infer<
  typeof createLegalActionPipelineSchema
>;
export type LegalActionPipelineUpdateInput = z.infer<
  typeof updateLegalActionPipelineSchema
>;
