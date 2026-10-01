/**
 * Patch imutável do contexto do caso (WorkflowInstance.context). Só duas
 * operações — SET e UNSET por caminho —, sem linguagem de transformação.
 *
 * Nunca muta o contexto recebido: trabalha numa cópia profunda e devolve o
 * contexto novo + as operações já com os valores resolvidos (para auditoria).
 */
import type { ContextOp } from "../definition/schema";
import type { JsonObject, JsonValue } from "../definition/types";
import { resolveValue, type FactScope } from "./conditions";
import { WorkflowDefinitionError } from "./errors";

export type AppliedContextOp =
  | { op: "SET"; path: string; value: JsonValue }
  | { op: "UNSET"; path: string };

export interface ContextPatchResult {
  context: JsonObject;
  applied: AppliedContextOp[];
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function setPath(target: JsonObject, path: string, value: JsonValue) {
  const segments = path.split(".");
  const leaf = segments.pop()!;
  let current = target;
  for (const segment of segments) {
    const next = current[segment];
    if (next === undefined) {
      const created: JsonObject = {};
      current[segment] = created;
      current = created;
    } else if (isPlainObject(next)) {
      current = next;
    } else {
      // Previsível: não sobrescreve dado de outro formato em silêncio.
      throw new WorkflowDefinitionError(
        `Contexto: "${segment}" em "${path}" já existe e não é objeto.`,
        [],
        "CONTEXT_PATH_CONFLICT",
      );
    }
  }
  current[leaf] = value;
}

function unsetPath(target: JsonObject, path: string) {
  const segments = path.split(".");
  const leaf = segments.pop()!;
  let current: JsonObject = target;
  for (const segment of segments) {
    const next = current[segment];
    if (!isPlainObject(next)) return; // nada a remover
    current = next;
  }
  delete current[leaf];
}

export function applyContextPatch(
  context: JsonObject,
  ops: readonly ContextOp[],
  scope: FactScope,
): ContextPatchResult {
  const next = structuredClone(context);
  const applied: AppliedContextOp[] = [];
  for (const op of ops) {
    if (op.op === "SET") {
      // Valor resolvido contra o escopo ANTES do patch (mesmo escopo do
      // guard da transição).
      const value = resolveValue(op.value, scope);
      setPath(next, op.path, value);
      applied.push({ op: "SET", path: op.path, value });
    } else {
      unsetPath(next, op.path);
      applied.push({ op: "UNSET", path: op.path });
    }
  }
  return { context: next, applied };
}
