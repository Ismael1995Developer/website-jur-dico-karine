/**
 * Atalhos tipados para escrever as definitions do bundle. Só montam o JSON
 * do schema existente (definition/schema.ts) — não são DSL nova: o
 * resultado é o mesmo objeto que se escreveria à mão.
 */
import type {
  ContextOp,
  DecisionOption,
  EffectTemplate,
  NodeOfType,
  WorkflowTransitionDef,
} from "../../definition/schema";
import type {
  FactRef,
  JsonObject,
  ValueExpr,
  WorkflowCondition,
} from "../../definition/types";

export type SetOp = Extract<ContextOp, { op: "SET" }>;
type EffectOf<K extends EffectTemplate["kind"]> = Extract<
  EffectTemplate,
  { kind: K }
>;
type Metadata = JsonObject;

/** Referência a fato: contexto (`a.b`), sinal (`$signal.…`) ou nó (`$node.…`). */
export const fact = (path: string): FactRef => ({ $fact: path });

export const set = (path: string, value: ValueExpr): SetOp => ({
  op: "SET",
  path,
  value,
});

/** Guard: o campo existe e não é nulo (string vazia passa — a API da
 * Rodada 4 valida trim/não vazio). */
export const present = (path: string): WorkflowCondition => ({
  fact: path,
  exists: true,
});

/** SPAWN_SUBFLOW "dispara e segue" com contexto inicial explícito. */
export const spawn = (
  key: string,
  definitionKey: string,
  subflowKey: string,
  context: SetOp[],
): EffectOf<"SPAWN_SUBFLOW"> => ({
  kind: "SPAWN_SUBFLOW",
  key,
  subflow: { definitionKey, subflowKey, context },
});

export const reminder = (
  key: string,
  title: string,
): EffectOf<"CREATE_REMINDER"> => ({ kind: "CREATE_REMINDER", key, title });

export const processStatus = (
  status: "finalizado" | "arquivado",
): EffectOf<"SET_PROCESS_STATUS"> => ({
  kind: "SET_PROCESS_STATUS",
  key: "status-processo",
  status,
});

/** Item de checklist que NÃO bloqueia a conclusão da tarefa. */
export const optionalItem = (title: string) => ({ title, required: false });

// ---------------------------------------------------------------------------
// Nós (mesmo JSON do schema, só sem repetição)
// ---------------------------------------------------------------------------

/** TASK com UMA saída (TASK_COMPLETED → `to`); voltar a ela cria nova
 * tarefa (nova visita). */
export function taskNode(args: {
  key: string;
  label: string;
  boardColumn: string;
  metadata: Metadata;
  to: string;
  checklist?: { title: string; required?: boolean }[];
  context?: SetOp[];
  effects?: EffectTemplate[];
}): NodeOfType<"TASK"> {
  return {
    key: args.key,
    type: "TASK",
    label: args.label,
    boardColumn: args.boardColumn,
    metadata: args.metadata,
    task: {
      title: args.label,
      ...(args.checklist && { checklist: args.checklist }),
    },
    transitions: [
      {
        on: "TASK_COMPLETED",
        to: args.to,
        ...(args.context && { context: args.context }),
        ...(args.effects && { effects: args.effects }),
      },
    ],
  };
}

export function decisionNode(args: {
  key: string;
  label: string;
  boardColumn: string;
  metadata: Metadata;
  question: string;
  options: DecisionOption[];
}): NodeOfType<"DECISION"> {
  return { type: "DECISION", ...args };
}

/** Opção de DECISION que grava a escolha em `path` (e, com `allowOther`, o
 * texto obrigatório em `otherPath`). */
export function option(
  key: string,
  label: string,
  to: string,
  extra: {
    path?: string;
    otherPath?: string;
    context?: SetOp[];
    effects?: EffectTemplate[];
  } = {},
): DecisionOption {
  const context = [
    ...(extra.path ? [set(extra.path, key)] : []),
    ...(extra.otherPath
      ? [set(extra.otherPath, fact("$signal.otherText"))]
      : []),
    ...(extra.context ?? []),
  ];
  return {
    key,
    label,
    to,
    ...(extra.otherPath && { allowOther: true }),
    ...(context.length > 0 && { context }),
    ...(extra.effects && { effects: extra.effects }),
  };
}

export function waitNode(args: {
  key: string;
  label: string;
  boardColumn: string;
  transitions: WorkflowTransitionDef[];
  metadata?: Metadata;
}): NodeOfType<"WAIT"> {
  return { type: "WAIT", ...args };
}

/** AUTO: `routes` em ordem (com guard) + saída padrão obrigatória. */
export function autoNode(args: {
  key: string;
  label: string;
  boardColumn: string;
  routes: { when: WorkflowCondition; to: string; context?: SetOp[] }[];
  fallback: string;
  onEnter?: EffectTemplate[];
}): NodeOfType<"AUTO"> {
  return {
    key: args.key,
    type: "AUTO",
    label: args.label,
    boardColumn: args.boardColumn,
    ...(args.onEnter && { onEnter: args.onEnter }),
    transitions: [
      ...args.routes.map((route) => ({ on: "AUTO" as const, ...route })),
      { on: "AUTO", to: args.fallback },
    ],
  };
}

export function endNode(args: {
  key: string;
  label: string;
  boardColumn: string;
  closeReason: string;
  onEnter?: EffectTemplate[];
}): NodeOfType<"END"> {
  return { type: "END", ...args };
}
