/**
 * Vocabulário e tipos-base do formato de `WorkflowDefinition.definition`
 * (JSON) — Motor de Workflow Jurídico, Rodada 2A.
 *
 * Os tipos de nó/transição/efeito são inferidos do schema Zod (schema.ts);
 * aqui ficam só as constantes de vocabulário e os tipos que o Zod não
 * infere bem (JSON e a DSL recursiva de condições). Nada aqui conhece
 * Prisma, banco, tenant ou regra jurídica específica.
 */

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export const NODE_TYPES = [
  "TASK",
  "DECISION",
  "WAIT",
  "SUBFLOW",
  "AUTO",
  "END",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

/** O que dispara uma transição declarada DENTRO de um nó. Qual gatilho cabe
 * em qual tipo de nó é regra do graph-validator (ex.: AUTO só em nó AUTO). */
export const TRANSITION_TRIGGERS = [
  "TASK_COMPLETED",
  "JUDICIAL_EVENT",
  "DOMAIN_EVENT",
  "SUBFLOW_ENDED",
  "AUTO",
] as const;
export type TransitionTrigger = (typeof TRANSITION_TRIGGERS)[number];

/** O que pode disparar uma transição GLOBAL (fora do caminho normal —
 * ex.: encerrar o caso de qualquer ponto). */
export const GLOBAL_TRIGGERS = [
  "GLOBAL_ACTION",
  "JUDICIAL_EVENT",
  "DOMAIN_EVENT",
  "SUBFLOW_ENDED",
] as const;
export type GlobalTrigger = (typeof GLOBAL_TRIGGERS)[number];

/** Ações de lifecycle de uma transição global (só GLOBAL_ACTION): mudam o
 * status do caso sem mudar de nó — SUSPEND: ACTIVE → PAUSED; RESUME:
 * PAUSED → ACTIVE. */
export const LIFECYCLE_ACTIONS = ["SUSPEND", "RESUME"] as const;
export type LifecycleAction = (typeof LIFECYCLE_ACTIONS)[number];

/**
 * Efeitos que a definition pode DECLARAR (onEnter / transições). CREATE_TASK,
 * COMPLETE_TASK e o SPAWN_SUBFLOW de um nó SUBFLOW são gerados pelo próprio
 * motor a partir do tipo do nó — nunca declarados à mão, para que "nó TASK"
 * e "tarefa criada" nunca divirjam.
 */
export const DECLARABLE_EFFECT_KINDS = [
  "CREATE_DEADLINE",
  "CREATE_HEARING",
  "CREATE_REMINDER",
  "SET_PROCESS_STATUS",
  "SPAWN_SUBFLOW",
] as const;
export type DeclarableEffectKind = (typeof DECLARABLE_EFFECT_KINDS)[number];

/**
 * DSL de condições — declarativa, sem eval/Function/strings executáveis.
 * `fact` é um caminho (ver schema.ts: FACT_PATH): sem prefixo, lê do
 * contexto do caso; `$signal.` lê do sinal recebido; `$node.` lê do nó atual
 * (`key`, `type`, `visit`).
 */
export type WorkflowCondition =
  | { fact: string; equals: JsonPrimitive }
  | { fact: string; in: JsonPrimitive[] }
  | { fact: string; exists: boolean }
  | { all: WorkflowCondition[] }
  | { any: WorkflowCondition[] }
  | { not: WorkflowCondition };

/** Referência a um fato, resolvida na hora da decisão (ex.: copiar a data
 * de um evento para o parâmetro de um efeito). Um objeto cuja ÚNICA chave é
 * `$fact` é sempre referência, nunca literal. */
export interface FactRef {
  $fact: string;
}
export type ValueExpr = FactRef | JsonValue;

export const GRAPH_ISSUE_CODES = [
  "SCHEMA",
  "DUPLICATE_NODE_KEY",
  "INITIAL_NODE_MISSING",
  "UNKNOWN_TARGET",
  "UNKNOWN_FROM_NODE",
  "UNREACHABLE_NODE",
  "NO_REACHABLE_END",
  "END_HAS_TRANSITIONS",
  "DECISION_HAS_TRANSITIONS",
  "NODE_WITHOUT_EXIT",
  "MISSING_FALLBACK",
  "TRANSITION_TRIGGER_NOT_ALLOWED",
  "TRANSITION_FIELD_NOT_ALLOWED",
  "SHADOWED_TRANSITION",
  "DUPLICATE_OPTION_KEY",
  "DUPLICATE_GLOBAL_KEY",
  "DUPLICATE_EFFECT_KEY",
  "GLOBAL_FROM_END",
  "AUTO_CYCLE",
  "AUTO_CHAIN_TOO_LONG",
  "INVALID_LIFECYCLE",
  "SUSPEND_WITHOUT_RESUME",
] as const;
export type WorkflowGraphIssueCode = (typeof GRAPH_ISSUE_CODES)[number];

export interface WorkflowGraphIssue {
  code: WorkflowGraphIssueCode;
  message: string;
  nodeKey?: string;
  /** Caminho no JSON (ex.: `nodes.3.transitions.0.to`). */
  path?: string;
}
