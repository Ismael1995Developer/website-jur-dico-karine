/**
 * Idempotência do sinal: `signalHash` = sha256 da forma canônica do sinal
 * NORMALIZADO (o mesmo schema Zod que `decide()` usa). Só o sinal entra no
 * hash — `now` e `expectedLockVersion` não fazem parte dele, então a mesma
 * requisição repetida em outro instante (ou com a tela defasada) continua
 * idempotente. A canonicalização é a mesma do checksum de definition (chaves
 * ordenadas, `undefined` some).
 */
import { createHash } from "node:crypto";
import type { JsonObject } from "../definition/types";
import { canonicalizeDefinition } from "../definition/versioning";
import { WorkflowSignalNotAcceptedError } from "../engine/errors";
import {
  workflowSignalSchema,
  type SignalSource,
  type WorkflowSignal,
  type WorkflowSignalInput,
} from "../engine/signals";

/** Mesma validação/normalização (trim etc.) de `decide()`, com o mesmo erro
 * INVALID_SIGNAL. */
export function normalizeSignal(input: WorkflowSignalInput): WorkflowSignal {
  const parsed = workflowSignalSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
  throw new WorkflowSignalNotAcceptedError(
    "INVALID_SIGNAL",
    `Sinal inválido: ${issues.map((i) => `${i.path || "(raiz)"}: ${i.message}`).join("; ")}`,
    { issues },
  );
}

function sha256(value: unknown): string {
  const hex = createHash("sha256")
    .update(canonicalizeDefinition(value), "utf8")
    .digest("hex");
  return `sha256:${hex}`;
}

export function computeSignalHash(signal: WorkflowSignal): string {
  return sha256(signal);
}

/**
 * Intenção de um START de caso raiz — tudo o que define QUAL caso nasce, já
 * com os padrões aplicados (ausente e `null`/`{}` não geram hashes
 * diferentes). A própria requestKey não entra (ela é a chave, não o
 * conteúdo); `now`, handlers e demais objetos de runtime também não.
 */
export interface StartRequestIdentity {
  definitionId: number;
  clientId: number;
  attendanceId: number | null;
  processId: number | null;
  startedVia: string;
  context: JsonObject;
  actorId: number | null;
  source: SignalSource;
  payload: JsonObject | null;
}

export function computeStartRequestHash(
  identity: StartRequestIdentity,
): string {
  return sha256(identity);
}
