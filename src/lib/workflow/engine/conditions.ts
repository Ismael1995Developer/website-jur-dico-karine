/**
 * DSL declarativa de condições (guards) — sem eval, Function ou strings
 * executáveis. Operadores: equals, in, exists, all, any, not.
 *
 * Fatos: caminho sem prefixo lê do CONTEXTO do caso (`pericia.tipo`);
 * `$signal.` lê do sinal recebido (`$signal.payload.resultado`,
 * `$signal.optionKey`); `$node.` lê do nó em avaliação (`key`, `type`,
 * `visit`).
 *
 * Caminho inexistente nunca lança: resolve para `undefined`, e aí
 * `equals`/`in` dão false e `exists` dá false. Só propriedades PRÓPRIAS de
 * objetos simples (e índices de array) são navegadas — nunca o protótipo.
 */
import { FORBIDDEN_PATH_SEGMENTS } from "../definition/schema";
import type {
  FactRef,
  JsonObject,
  JsonValue,
  NodeType,
  ValueExpr,
  WorkflowCondition,
} from "../definition/types";

export interface FactScope {
  context: JsonObject;
  /** O sinal validado (objeto JSON). */
  signal: Readonly<Record<string, unknown>>;
  node: { key: string; type: NodeType; visit: number } | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function step(current: unknown, segment: string): unknown {
  if (FORBIDDEN_PATH_SEGMENTS.has(segment)) return undefined;
  if (Array.isArray(current)) {
    if (!/^\d+$/.test(segment)) return undefined;
    return current[Number(segment)];
  }
  if (
    isRecord(current) &&
    Object.prototype.hasOwnProperty.call(current, segment)
  ) {
    return current[segment];
  }
  return undefined;
}

/** Valor do fato no escopo; `undefined` quando o caminho não existe. */
export function resolveFact(path: string, scope: FactScope): unknown {
  const segments = path.split(".");
  let current: unknown;
  if (segments[0] === "$signal") {
    current = scope.signal;
    segments.shift();
  } else if (segments[0] === "$node") {
    current = scope.node;
    segments.shift();
  } else {
    current = scope.context;
  }
  for (const segment of segments) {
    current = step(current, segment);
    if (current === undefined) return undefined;
  }
  return current;
}

export function evaluateCondition(
  condition: WorkflowCondition,
  scope: FactScope,
): boolean {
  if ("all" in condition) {
    return condition.all.every((item) => evaluateCondition(item, scope));
  }
  if ("any" in condition) {
    return condition.any.some((item) => evaluateCondition(item, scope));
  }
  if ("not" in condition) {
    return !evaluateCondition(condition.not, scope);
  }
  const value = resolveFact(condition.fact, scope);
  if ("equals" in condition) return value === condition.equals;
  if ("in" in condition) {
    return value !== undefined && condition.in.some((item) => item === value);
  }
  // exists: presente e não nulo.
  return (value !== undefined && value !== null) === condition.exists;
}

export function isFactRef(value: unknown): value is FactRef {
  return (
    isRecord(value) &&
    Object.keys(value).length === 1 &&
    typeof value.$fact === "string"
  );
}

/**
 * Resolve um valor declarado (literal ou `{ $fact }`). Fato ausente vira
 * `null` (previsível). O resultado é sempre uma CÓPIA — nunca uma referência
 * para dentro do contexto/sinal de entrada.
 */
export function resolveValue(value: ValueExpr, scope: FactScope): JsonValue {
  const resolved = isFactRef(value) ? resolveFact(value.$fact, scope) : value;
  return resolved === undefined ? null : structuredClone(resolved as JsonValue);
}
