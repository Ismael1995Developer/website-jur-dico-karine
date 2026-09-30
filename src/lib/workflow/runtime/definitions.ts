/**
 * Carregamento e regras de uso de WorkflowDefinition no runtime.
 *
 * - Instância existente: SEMPRE a versão exata de `definitionId` — nunca a
 *   "mais recente". PUBLISHED e RETIRED dirigem; DRAFT nunca (retirar uma
 *   versão impede casos NOVOS, não quebra os antigos).
 * - Caso raiz novo: só PUBLISHED.
 * - Subfluxo: `definitionKey` do template + a MESMA versão da definition do
 *   pai (trabalhista v1 → pericia v1). PUBLISHED ou RETIRED; DRAFT ou
 *   combinação inexistente = erro de configuração (rollback). Um caso v1
 *   nunca passa a usar pericia v2 sozinho.
 */
import type { WorkflowDefinition } from "@prisma/client";
import {
  compileWorkflowDefinition,
  type CompiledWorkflowDefinition,
} from "../definition/compile";
import type { DbClient } from "@/lib/db-transaction";
import { WorkflowRuntimeError } from "./errors";
import type { DefinitionRef } from "./types";

export const DEFINITION_STATUSES = ["DRAFT", "PUBLISHED", "RETIRED"] as const;
/** Podem dirigir instância existente e gerar subfluxo. */
const EXECUTABLE: ReadonlySet<string> = new Set(["PUBLISHED", "RETIRED"]);

type DefinitionLike = Pick<
  WorkflowDefinition,
  "id" | "key" | "version" | "status"
>;

const label = (d: DefinitionLike) =>
  `"${d.key}" v${d.version} (#${d.id}, ${d.status})`;

/** Caso raiz NOVO: só PUBLISHED. */
export function assertCanStartRoot(definition: DefinitionLike): void {
  if (definition.status !== "PUBLISHED") {
    throw new WorkflowRuntimeError(
      "DEFINITION_NOT_STARTABLE",
      `Definition ${label(definition)} não pode iniciar caso novo: só versão PUBLISHED.`,
      { definitionId: definition.id, status: definition.status },
    );
  }
}

/** Instância existente ou subfluxo: PUBLISHED ou RETIRED; DRAFT nunca. */
export function assertCanDrive(definition: DefinitionLike): void {
  if (!EXECUTABLE.has(definition.status)) {
    throw new WorkflowRuntimeError(
      "DEFINITION_NOT_EXECUTABLE",
      `Definition ${label(definition)} não pode dirigir caso: só PUBLISHED ou RETIRED.`,
      { definitionId: definition.id, status: definition.status },
    );
  }
}

/** Valida o resultado da busca do subfluxo por key + versão do pai. */
export function assertSubflowDefinition<T extends DefinitionLike>(
  found: T | null,
  key: string,
  parentVersion: number,
): T {
  if (!found) {
    throw new WorkflowRuntimeError(
      "SUBFLOW_DEFINITION_NOT_FOUND",
      `Subfluxo "${key}" v${parentVersion} não existe: o subfluxo usa sempre a MESMA versão da definition do pai.`,
      { key, version: parentVersion },
    );
  }
  assertCanDrive(found);
  return found;
}

export async function loadDefinitionById(
  db: DbClient,
  id: number,
): Promise<WorkflowDefinition> {
  const definition = await db.workflowDefinition.findUnique({ where: { id } });
  if (!definition) {
    throw new WorkflowRuntimeError(
      "DEFINITION_NOT_FOUND",
      `WorkflowDefinition #${id} não existe.`,
      { definitionId: id },
    );
  }
  return definition;
}

export async function resolveSubflowDefinition(
  db: DbClient,
  key: string,
  parentVersion: number,
): Promise<WorkflowDefinition> {
  const found = await db.workflowDefinition.findUnique({
    where: { key_version: { key, version: parentVersion } },
  });
  return assertSubflowDefinition(found, key, parentVersion);
}

/** Compila a linha do banco (valida engineVersion, schema, grafo e — fora de
 * DRAFT — o checksum gravado na publicação). */
export function compileStoredDefinition(
  row: WorkflowDefinition,
): CompiledWorkflowDefinition {
  return compileWorkflowDefinition({
    key: row.key,
    version: row.version,
    engineVersion: row.engineVersion,
    definition: row.definition,
    checksum: row.checksum,
  });
}

export const definitionRef = (row: WorkflowDefinition): DefinitionRef => ({
  id: row.id,
  key: row.key,
  version: row.version,
  name: row.name,
});
