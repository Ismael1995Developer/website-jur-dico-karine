/**
 * Versionamento de WorkflowDefinition — utilitários puros e determinísticos.
 *
 * - engineVersion: versão do motor para a qual o JSON foi escrito. O motor
 *   recusa versões que não conhece (nunca "tenta interpretar").
 * - checksum: sha256 da forma CANÔNICA do JSON (chaves de objeto ordenadas,
 *   sem espaços; ordem de arrays preservada — nela a ordem importa:
 *   primeira transição que casa vence). Mesmo conteúdo ⇒ mesmo checksum,
 *   independente da ordem em que as chaves foram escritas.
 *
 * Este é o ÚNICO arquivo do motor que usa node:crypto; `decide()` não o
 * importa.
 */
import { createHash } from "node:crypto";
import { WorkflowDefinitionError } from "../engine/errors";

export const CURRENT_ENGINE_VERSION = 1;
export const SUPPORTED_ENGINE_VERSIONS: readonly number[] = [1];

export function isSupportedEngineVersion(engineVersion: number): boolean {
  return SUPPORTED_ENGINE_VERSIONS.includes(engineVersion);
}

export function assertSupportedEngineVersion(engineVersion: number): void {
  if (!isSupportedEngineVersion(engineVersion)) {
    throw new WorkflowDefinitionError(
      `engineVersion ${engineVersion} não suportada (suportadas: ${SUPPORTED_ENGINE_VERSIONS.join(", ")}).`,
      [],
      "UNSUPPORTED_ENGINE_VERSION",
    );
  }
}

function canonical(value: unknown, path: string): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) {
        throw new WorkflowDefinitionError(
          `Valor não-JSON em ${path || "(raiz)"}: número não finito.`,
          [],
          "NOT_JSON",
        );
      }
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map((item, index) => canonical(item, `${path}[${index}]`)).join(",")}]`;
      }
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new WorkflowDefinitionError(
          `Valor não-JSON em ${path || "(raiz)"}: objeto não literal.`,
          [],
          "NOT_JSON",
        );
      }
      const record = value as Record<string, unknown>;
      // `undefined` some, como em JSON.stringify — um campo opcional ausente
      // e um explicitamente undefined geram o mesmo checksum.
      const entries = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
        .map(
          (key) =>
            `${JSON.stringify(key)}:${canonical(record[key], path ? `${path}.${key}` : key)}`,
        );
      return `{${entries.join(",")}}`;
    }
    default:
      throw new WorkflowDefinitionError(
        `Valor não-JSON em ${path || "(raiz)"}: ${typeof value}.`,
        [],
        "NOT_JSON",
      );
  }
}

/** Forma canônica (string) do JSON da definition. */
export function canonicalizeDefinition(definition: unknown): string {
  return canonical(definition, "");
}

/** `sha256:<hex>` da forma canônica — o valor de WorkflowDefinition.checksum. */
export function computeDefinitionChecksum(definition: unknown): string {
  const hex = createHash("sha256")
    .update(canonicalizeDefinition(definition), "utf8")
    .digest("hex");
  return `sha256:${hex}`;
}

export function verifyDefinitionChecksum(
  definition: unknown,
  checksum: string,
): boolean {
  return computeDefinitionChecksum(definition) === checksum;
}
