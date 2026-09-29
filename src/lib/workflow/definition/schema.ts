/**
 * Schema Zod do JSON guardado em `WorkflowDefinition.definition`.
 *
 * Divisão de responsabilidade: este schema valida só o FORMATO (campos,
 * tipos, padrões de chave). Regras que dependem do grafo inteiro — destino
 * existe, gatilho cabe no tipo do nó, END sem saída, ciclo só de AUTO etc. —
 * ficam no graph-validator, com mensagens próprias.
 *
 * Tudo é serializável em JSON: nenhuma função, expressão ou string
 * executável. Objetos são ESTRITOS (chave desconhecida = erro), para que um
 * erro de digitação no template nunca seja ignorado em silêncio.
 */
import { z } from "zod";
import {
  GLOBAL_TRIGGERS,
  LIFECYCLE_ACTIONS,
  TRANSITION_TRIGGERS,
  type JsonValue,
  type WorkflowCondition,
  type WorkflowGraphIssue,
} from "./types";

/** Chaves de nó/opção/ação/evento/coluna: MAIÚSCULAS, dígitos e `_` (mesmo
 * padrão das chaves de etapa do Kanban de Ações). */
export const WORKFLOW_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;
/** Chave de template (WorkflowDefinition.key) e de efeito declarado. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** Caminho no contexto: até 8 segmentos `identificador`. */
const CONTEXT_PATH_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*){0,7}$/;
/** Caminho de fato: raiz opcional `$signal.`/`$node.`; segmentos podem ser
 * índices de array. */
const FACT_PATH_PATTERN =
  /^(\$(signal|node)\.)?[A-Za-z0-9_]+(\.[A-Za-z0-9_]+){0,9}$/;
/** Nunca navegar/escrever no protótipo de um objeto. */
export const FORBIDDEN_PATH_SEGMENTS: ReadonlySet<string> = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

const noForbiddenSegment = (path: string) =>
  path.split(".").every((segment) => !FORBIDDEN_PATH_SEGMENTS.has(segment));

export const workflowKeySchema = (label: string) =>
  z
    .string()
    .regex(
      WORKFLOW_KEY_PATTERN,
      `${label}: use MAIÚSCULAS, números e _ (ex.: ELABORAR_INICIAL)`,
    );

const nodeKey = workflowKeySchema("Chave de nó");
const slug = (label: string) =>
  z
    .string()
    .regex(
      SLUG_PATTERN,
      `${label}: use minúsculas, números, _ e - (ex.: trabalhista)`,
    );
const label = z.string().trim().min(1).max(200);

export const contextPathSchema = z
  .string()
  .regex(
    CONTEXT_PATH_PATTERN,
    "Caminho de contexto inválido (ex.: pericia.tipo)",
  )
  .refine(noForbiddenSegment, "Caminho de contexto usa segmento proibido");

export const factPathSchema = z
  .string()
  .regex(FACT_PATH_PATTERN, "Caminho de fato inválido (ex.: pericia.tipo)")
  .refine(noForbiddenSegment, "Caminho de fato usa segmento proibido");

export const jsonValueSchema = z.json() as z.ZodType<JsonValue>;
const jsonPrimitiveSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);
export const jsonObjectSchema = z.record(z.string(), jsonValueSchema);

export const factRefSchema = z.strictObject({ $fact: factPathSchema });

function looksLikeFactRef(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "$fact" in value
  );
}

/** Valor literal JSON ou referência `{ "$fact": "caminho" }`. Um `$fact` mal
 * formado é erro — nunca vira literal por acidente. */
const valueExprSchema = z.union([
  factRefSchema,
  jsonValueSchema.refine(
    (value) => !looksLikeFactRef(value),
    "Referência $fact inválida",
  ),
]);

export const conditionSchema: z.ZodType<WorkflowCondition> = z.lazy(() =>
  z.union([
    z.strictObject({ fact: factPathSchema, equals: jsonPrimitiveSchema }),
    z.strictObject({
      fact: factPathSchema,
      in: z.array(jsonPrimitiveSchema).min(1).max(100),
    }),
    z.strictObject({ fact: factPathSchema, exists: z.boolean() }),
    z.strictObject({ all: z.array(conditionSchema).min(1).max(20) }),
    z.strictObject({ any: z.array(conditionSchema).min(1).max(20) }),
    z.strictObject({ not: conditionSchema }),
  ]),
);

const setContextOpSchema = z.strictObject({
  op: z.literal("SET"),
  path: contextPathSchema,
  value: valueExprSchema,
});

export const contextOpSchema = z.discriminatedUnion("op", [
  setContextOpSchema,
  z.strictObject({ op: z.literal("UNSET"), path: contextPathSchema }),
]);

/** Campos de prazo fatal: pela regra da V1, prazo fatal só nasce depois de
 * confirmação humana — nunca de um efeito declarado no template. */
const FATAL_DEADLINE_PARAMS = [
  "isFatal",
  "fatalConfirmedAt",
  "fatalConfirmedById",
];
const paramsSchema = z.record(z.string().min(1).max(64), valueExprSchema);

const subflowRefSchema = z.strictObject({
  /** WorkflowDefinition.key do template do subfluxo. */
  definitionKey: slug("definitionKey do subfluxo"),
  /** Tipo do subfluxo (vira WorkflowInstance.subflowKey). */
  subflowKey: workflowKeySchema("subflowKey"),
  /**
   * Contexto INICIAL do filho — a mesma DSL de `context` das transições,
   * só com SET. O filho recebe APENAS o que estiver declarado aqui, resolvido
   * no momento do spawn num objeto novo; nada do contexto do pai é copiado
   * implicitamente. Ausente = filho nasce com `{}`.
   */
  context: z.array(setContextOpSchema).max(20).optional(),
});

const effectKey = slug("Chave de efeito");

export const effectTemplateSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("CREATE_DEADLINE"),
    key: effectKey,
    title: label,
    params: paramsSchema
      .refine(
        (params) => FATAL_DEADLINE_PARAMS.every((name) => !(name in params)),
        "Prazo fatal não nasce de efeito do template: exige confirmação humana",
      )
      .optional(),
  }),
  z.strictObject({
    kind: z.literal("CREATE_HEARING"),
    key: effectKey,
    params: paramsSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("CREATE_REMINDER"),
    key: effectKey,
    title: label,
    params: paramsSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("SET_PROCESS_STATUS"),
    key: effectKey,
    status: z.string().trim().min(1).max(40),
  }),
  z.strictObject({
    /** Subfluxo "dispara e segue" (ex.: perícias simultâneas). Para
     * "dispara e espera", use um nó SUBFLOW. */
    kind: z.literal("SPAWN_SUBFLOW"),
    key: effectKey,
    subflow: subflowRefSchema,
  }),
]);

const effectsSchema = z.array(effectTemplateSchema).max(20).optional();
const contextOpsSchema = z.array(contextOpSchema).max(20).optional();

export const transitionSchema = z.strictObject({
  on: z.enum(TRANSITION_TRIGGERS),
  to: nodeKey,
  /** Tipo de evento (obrigatório em JUDICIAL_EVENT/DOMAIN_EVENT). */
  event: workflowKeySchema("event").optional(),
  /** Filtro de resultado do subfluxo (só SUBFLOW_ENDED). */
  outcome: workflowKeySchema("outcome").optional(),
  when: conditionSchema.optional(),
  effects: effectsSchema,
  context: contextOpsSchema,
});

export const globalTransitionSchema = z.strictObject({
  key: workflowKeySchema("Chave da transição global"),
  on: z.enum(GLOBAL_TRIGGERS),
  /** Ação (obrigatória em GLOBAL_ACTION — ex.: CLOSE_CASE). */
  action: workflowKeySchema("action").optional(),
  event: workflowKeySchema("event").optional(),
  subflowKey: workflowKeySchema("subflowKey").optional(),
  outcome: workflowKeySchema("outcome").optional(),
  /** Restringe os nós de origem; ausente = qualquer nó não-END. */
  from: z.array(nodeKey).min(1).max(200).optional(),
  /** Obrigatório, exceto em transição de lifecycle (que não muda de nó). */
  to: nodeKey.optional(),
  /** SUSPEND/RESUME: muda só o status do caso (ver LIFECYCLE_ACTIONS). */
  lifecycle: z.enum(LIFECYCLE_ACTIONS).optional(),
  /** Também vale com o caso PAUSED — só para encerrar (destino END). */
  allowWhenPaused: z.boolean().optional(),
  when: conditionSchema.optional(),
  effects: effectsSchema,
  context: contextOpsSchema,
});

const baseNodeShape = {
  key: nodeKey,
  label,
  /** Coluna do quadro enquanto o caso está neste nó. */
  boardColumn: workflowKeySchema("boardColumn"),
  onEnter: effectsSchema,
  transitions: z.array(transitionSchema).max(50).optional(),
  metadata: jsonObjectSchema.optional(),
};

const decisionOptionSchema = z.strictObject({
  key: workflowKeySchema("Chave de opção"),
  label,
  to: nodeKey,
  /** Opção "Outro": exige texto livre na resposta. */
  allowOther: z.boolean().optional(),
  effects: effectsSchema,
  context: contextOpsSchema,
});

export const workflowNodeSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...baseNodeShape,
    type: z.literal("TASK"),
    /** Tarefa (LegalAction) que o motor pede para criar ao entrar no nó. */
    task: z.strictObject({
      title: label,
      actionType: z.string().trim().min(1).max(80).optional(),
      checklist: z
        .array(
          z.strictObject({
            title: z.string().trim().min(1).max(255),
            required: z.boolean().optional(),
          }),
        )
        .max(50)
        .optional(),
    }),
  }),
  z.strictObject({
    ...baseNodeShape,
    type: z.literal("DECISION"),
    question: z.string().trim().min(1).max(500),
    options: z.array(decisionOptionSchema).min(1).max(30),
  }),
  z.strictObject({ ...baseNodeShape, type: z.literal("WAIT") }),
  z.strictObject({
    ...baseNodeShape,
    type: z.literal("SUBFLOW"),
    subflow: subflowRefSchema,
  }),
  z.strictObject({ ...baseNodeShape, type: z.literal("AUTO") }),
  z.strictObject({
    ...baseNodeShape,
    type: z.literal("END"),
    /** Vira WorkflowInstance.closeReason ao encerrar. */
    closeReason: workflowKeySchema("closeReason").optional(),
  }),
]);

export const workflowGraphSchema = z.strictObject({
  initialNode: nodeKey,
  nodes: z.array(workflowNodeSchema).min(1).max(200),
  globalTransitions: z.array(globalTransitionSchema).max(50).optional(),
  metadata: jsonObjectSchema.optional(),
});

export type WorkflowGraph = z.infer<typeof workflowGraphSchema>;
export type WorkflowNode = z.infer<typeof workflowNodeSchema>;
export type WorkflowTransitionDef = z.infer<typeof transitionSchema>;
export type GlobalTransitionDef = z.infer<typeof globalTransitionSchema>;
export type DecisionOption = z.infer<typeof decisionOptionSchema>;
export type EffectTemplate = z.infer<typeof effectTemplateSchema>;
export type ContextOp = z.infer<typeof contextOpSchema>;
export type NodeOfType<T extends WorkflowNode["type"]> = Extract<
  WorkflowNode,
  { type: T }
>;

/** Converte issues do Zod no mesmo formato de issue do graph-validator. */
export function zodIssuesToGraphIssues(
  issues: readonly z.core.$ZodIssue[],
): WorkflowGraphIssue[] {
  return issues.map((issue) => ({
    code: "SCHEMA",
    message: issue.message,
    path: issue.path.map(String).join(".") || undefined,
  }));
}

export type ParseGraphResult =
  | { success: true; graph: WorkflowGraph }
  | { success: false; issues: WorkflowGraphIssue[] };

export function parseWorkflowGraph(input: unknown): ParseGraphResult {
  const parsed = workflowGraphSchema.safeParse(input);
  return parsed.success
    ? { success: true, graph: parsed.data }
    : { success: false, issues: zodIssuesToGraphIssues(parsed.error.issues) };
}
