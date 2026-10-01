/**
 * "Compila" uma WorkflowDefinition para o motor: única porta de entrada de
 * definitions em `decide()`. Valida, na ordem, engineVersion → schema →
 * grafo → checksum (quando informado) e devolve o grafo congelado + índice
 * de nós. `decide()` confia nesse objeto e não revalida o grafo a cada sinal.
 *
 * Recebe dados simples (não o model Prisma) — a Rodada 2B mapeia a linha do
 * banco para `WorkflowDefinitionInput`.
 */
import { WorkflowDefinitionError } from "../engine/errors";
import { validateWorkflowGraph } from "./graph-validator";
import {
  parseWorkflowGraph,
  type WorkflowGraph,
  type WorkflowNode,
} from "./schema";
import {
  assertSupportedEngineVersion,
  verifyDefinitionChecksum,
} from "./versioning";

export interface WorkflowDefinitionInput {
  key: string;
  version: number;
  engineVersion: number;
  /** JSON cru de WorkflowDefinition.definition. */
  definition: unknown;
  /** Quando informado (definition publicada), precisa bater. */
  checksum?: string | null;
}

declare const compiledBrand: unique symbol;

export interface CompiledWorkflowDefinition {
  readonly key: string;
  readonly version: number;
  readonly engineVersion: number;
  readonly graph: WorkflowGraph;
  readonly nodes: ReadonlyMap<string, WorkflowNode>;
  /** Só `compileWorkflowDefinition` produz este tipo. */
  readonly [compiledBrand]: true;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function compileWorkflowDefinition(
  input: WorkflowDefinitionInput,
): CompiledWorkflowDefinition {
  assertSupportedEngineVersion(input.engineVersion);

  const parsed = parseWorkflowGraph(input.definition);
  if (!parsed.success) {
    throw new WorkflowDefinitionError(
      `Definition "${input.key}" v${input.version} fora do formato esperado.`,
      parsed.issues,
      "INVALID_SCHEMA",
    );
  }

  const issues = validateWorkflowGraph(parsed.graph);
  if (issues.length > 0) {
    throw new WorkflowDefinitionError(
      `Definition "${input.key}" v${input.version} tem ${issues.length} problema(s) estrutural(is).`,
      issues,
      "INVALID_GRAPH",
    );
  }

  if (
    input.checksum != null &&
    !verifyDefinitionChecksum(input.definition, input.checksum)
  ) {
    throw new WorkflowDefinitionError(
      `Checksum da definition "${input.key}" v${input.version} não confere — conteúdo alterado após a publicação?`,
      [],
      "CHECKSUM_MISMATCH",
    );
  }

  const graph = deepFreeze(parsed.graph);
  return Object.freeze({
    key: input.key,
    version: input.version,
    engineVersion: input.engineVersion,
    graph,
    nodes: new Map(graph.nodes.map((node) => [node.key, node])),
  }) as unknown as CompiledWorkflowDefinition;
}
