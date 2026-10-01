/**
 * WorkflowSignal — o que pode acontecer com um caso. Validado com Zod na
 * entrada de `decide()` (o sinal vem das bordas: UI, eventos, sistema).
 * Nada aqui é persistido: a Rodada 2B grava o sinal aceito como
 * WorkflowTransition (signalType, signalKey, payload, actorId, source...).
 */
import { z } from "zod";
import { jsonObjectSchema, workflowKeySchema } from "../definition/schema";

export const SIGNAL_TYPES = [
  "START",
  "TASK_COMPLETED",
  "DECISION_ANSWERED",
  "JUDICIAL_EVENT",
  "DOMAIN_EVENT",
  "GLOBAL_ACTION",
  "MANUAL_OVERRIDE",
  "SUBFLOW_ENDED",
] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

/** Mesmo vocabulário de WorkflowTransition.source. */
export const SIGNAL_SOURCES = ["USER", "SYSTEM", "API", "MIGRATION"] as const;
export type SignalSource = (typeof SIGNAL_SOURCES)[number];

const ref = z.string().trim().min(1).max(200);
const positiveId = z.number().int().positive();

const common = {
  /** Idempotência: ver `workflowKeys` (keys.ts). */
  signalKey: ref,
  source: z.enum(SIGNAL_SOURCES),
  actorId: positiveId.nullable().optional(),
  /** Dados livres do sinal (vão para WorkflowTransition.payload). */
  payload: jsonObjectSchema.optional(),
};

export const workflowSignalSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...common, type: z.literal("START") }),
  z.strictObject({
    ...common,
    type: z.literal("TASK_COMPLETED"),
    /** taskRef do CREATE_TASK (`workflowKeys.taskRef`) que foi concluído. */
    taskRef: ref,
    /** LegalAction.id — informativo; a checagem contra banco é da 2B. */
    taskId: positiveId.optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("DECISION_ANSWERED"),
    /** Decisão respondida — precisa ser o nó E a visita atuais. */
    nodeKey: workflowKeySchema("nodeKey"),
    nodeVisit: positiveId,
    optionKey: workflowKeySchema("optionKey"),
    otherText: z.string().trim().max(2000).optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("JUDICIAL_EVENT"),
    eventType: workflowKeySchema("eventType"),
    judicialEventId: positiveId.optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("DOMAIN_EVENT"),
    eventType: workflowKeySchema("eventType"),
    entityType: z.string().trim().min(1).max(64).optional(),
    entityId: z
      .union([z.number().int(), z.string().trim().min(1).max(100)])
      .optional(),
  }),
  z.strictObject({
    ...common,
    type: z.literal("GLOBAL_ACTION"),
    action: workflowKeySchema("action"),
  }),
  z.strictObject({
    ...common,
    type: z.literal("MANUAL_OVERRIDE"),
    targetNodeKey: workflowKeySchema("targetNodeKey"),
    /** Obrigatório: override é exceção auditável. RBAC fica fora do motor. */
    reason: z.string().trim().min(1, "reason é obrigatório").max(2000),
  }),
  z.strictObject({
    ...common,
    type: z.literal("SUBFLOW_ENDED"),
    subflowKey: workflowKeySchema("subflowKey"),
    /** spawnRef do SPAWN_SUBFLOW que originou o subfluxo. */
    spawnRef: ref,
    outcome: workflowKeySchema("outcome").optional(),
    childInstanceId: positiveId.optional(),
  }),
]);

export type WorkflowSignal = z.infer<typeof workflowSignalSchema>;
/** Forma aceita na entrada (antes do trim/validação). */
export type WorkflowSignalInput = z.input<typeof workflowSignalSchema>;
export type SignalOfType<T extends SignalType> = Extract<
  WorkflowSignal,
  { type: T }
>;
