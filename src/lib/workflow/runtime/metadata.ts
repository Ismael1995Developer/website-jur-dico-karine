/**
 * Metadados internos do runtime em WorkflowTransition.payload, sob a chave
 * reservada `__workflow` (o payload do sinal fica ao lado, em
 * `signalPayload`, sem colidir com ela).
 *
 * WorkflowInstance guarda só o `nodeVisit` do nó ATUAL; o mapa `visits` do
 * motor é reconstruído daqui: máximo de `toNodeVisit` por nó entre os passos
 * que realmente ENTRARAM no nó. SUSPEND/RESUME gravam linha apontando para o
 * mesmo nó sem entrar nele (`enteredNode: false`) — por isso NUNCA se conta
 * linhas por toNodeKey.
 *
 * Só dados pequenos: ids, refs, hash, patch aplicado. Texto bruto de
 * intimação, documentos e payloads externos grandes ficam na fonte
 * (JudicialEvent etc.), não aqui.
 *
 * Nada é gravado duas vezes na mesma linha: o `payload` do sinal (dado de
 * negócio) existe só em `signalPayload`; `__workflow.signal` guarda só os
 * campos do sinal que NÃO têm coluna própria (tipo, chave, origem, ator,
 * opção, texto "Outro", motivo e evento judicial já estão nas colunas).
 */
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { LIFECYCLE_ACTIONS, type JsonObject } from "../definition/types";
import type { AppliedContextOp } from "../engine/context";
import type { WorkflowSignal } from "../engine/signals";
import type { TransitionStep } from "../engine/types";
import { WorkflowRuntimeError } from "./errors";

export const WORKFLOW_PAYLOAD_KEY = "__workflow";
export const TRANSITION_METADATA_VERSION = 1;

export interface TransitionMetadata {
  schemaVersion: 1;
  /** signalKey do sinal que originou a cadeia (igual à do passo 0). */
  rootSignalKey: string;
  /** Só no passo 0 (o do sinal raiz); `null` nos passos AUTO. */
  signalHash: string | null;
  /** Posição do passo na decisão (0 = sinal; 1..N = AUTO). */
  stepIndex: number;
  /** Regra da definition usada (ex.: `node:TRIAGEM/t:0`, `global:X`). */
  transitionRef: string;
  /** Visita do nó de destino (a atual, em lifecycle). */
  toNodeVisit: number;
  /** true = entrou/reentrou no nó; false = SUSPEND/RESUME. */
  enteredNode: boolean;
  lifecycle: (typeof LIFECYCLE_ACTIONS)[number] | null;
  /** WorkflowDefinition (versão exata) que decidiu o passo. */
  definitionId: number;
  contextPatch: AppliedContextOp[];
  /** Campos do sinal raiz sem coluna própria (sem `payload`) — só no
   * passo 0. */
  signal: JsonObject | null;
  /** Hash da intenção do START de caso raiz com requestKey (ver
   * start.ts) — só no passo 0 desse START; `null` nos demais. */
  startRequestHash: string | null;
}

const metadataSchema = z.object({
  schemaVersion: z.literal(TRANSITION_METADATA_VERSION),
  rootSignalKey: z.string().min(1),
  signalHash: z.string().min(1).nullable(),
  stepIndex: z.number().int().min(0),
  transitionRef: z.string().min(1),
  toNodeVisit: z.number().int().positive(),
  enteredNode: z.boolean(),
  lifecycle: z.enum(LIFECYCLE_ACTIONS).nullable(),
  definitionId: z.number().int().positive(),
  contextPatch: z.array(z.record(z.string(), z.unknown())),
  signal: z.record(z.string(), z.unknown()).nullable(),
  startRequestHash: z.string().min(1).nullable().default(null),
});

/**
 * Campos do sinal raiz que NÃO estão nas colunas da mesma linha. Um campo só
 * sai quando o valor é idêntico ao da coluna (sem perda: se o motor gravou
 * outro valor na coluna — ex.: `otherText` de opção que não aceita texto —,
 * o do sinal continua aqui).
 */
function signalWithoutColumns(
  signalFields: Omit<WorkflowSignal, "payload">,
  step: TransitionStep,
  judicialEventId: number | null,
): JsonObject {
  const columns: Record<string, unknown> = {
    type: step.signalType,
    signalKey: step.signalKey,
    source: step.source,
    actorId: step.actorId,
    optionKey: step.optionKey,
    otherText: step.otherText,
    reason: step.note,
    judicialEventId,
  };
  return Object.fromEntries(
    Object.entries(signalFields).filter(
      ([field, value]) =>
        !(field in columns && (value ?? null) === (columns[field] ?? null)),
    ),
  ) as JsonObject;
}

export function buildTransitionPayload(args: {
  step: TransitionStep;
  rootSignal: WorkflowSignal;
  signalHash: string;
  definitionId: number;
  /** Coluna judicialEventId desta linha (só no passo 0). */
  judicialEventId?: number | null;
  startRequestHash?: string | null;
}): Prisma.InputJsonObject {
  const { step, rootSignal, signalHash, definitionId } = args;
  const isRoot = step.index === 0;
  const { payload, ...signalFields } = rootSignal;
  const metadata: TransitionMetadata = {
    schemaVersion: TRANSITION_METADATA_VERSION,
    rootSignalKey: rootSignal.signalKey,
    signalHash: isRoot ? signalHash : null,
    stepIndex: step.index,
    transitionRef: step.transitionRef,
    toNodeVisit: step.toNodeVisit,
    enteredNode: step.lifecycle === null,
    lifecycle: step.lifecycle,
    definitionId,
    contextPatch: step.contextPatch,
    signal: isRoot
      ? signalWithoutColumns(signalFields, step, args.judicialEventId ?? null)
      : null,
    startRequestHash: isRoot ? (args.startRequestHash ?? null) : null,
  };
  return {
    [WORKFLOW_PAYLOAD_KEY]: metadata as unknown as Prisma.InputJsonObject,
    signalPayload:
      isRoot && payload ? (payload as Prisma.InputJsonObject) : null,
  };
}

/** Metadados de uma linha, ou `null` se ela não os tem / estão fora do
 * formato. */
export function readTransitionMetadata(
  payload: unknown,
): TransitionMetadata | null {
  if (typeof payload !== "object" || payload === null) return null;
  const raw = (payload as Record<string, unknown>)[WORKFLOW_PAYLOAD_KEY];
  const parsed = metadataSchema.safeParse(raw);
  return parsed.success ? (parsed.data as TransitionMetadata) : null;
}

/**
 * `visits` do motor a partir do histórico: max(toNodeVisit) por nó entre os
 * passos com `enteredNode = true`. Linha sem metadado = histórico que o
 * runtime não gravou → erro (nunca "chutar" visita por contagem de linhas).
 */
export function reconstructVisits(
  rows: readonly { id?: number; toNodeKey: string; payload: unknown }[],
): Record<string, number> {
  const visits: Record<string, number> = {};
  for (const row of rows) {
    const metadata = readTransitionMetadata(row.payload);
    if (!metadata) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `WorkflowTransition${row.id ? ` #${row.id}` : ""} (→ ${row.toNodeKey}) sem metadados "${WORKFLOW_PAYLOAD_KEY}": não dá para reconstruir as visitas.`,
        { transitionId: row.id ?? null },
      );
    }
    if (!metadata.enteredNode) continue;
    visits[row.toNodeKey] = Math.max(
      visits[row.toNodeKey] ?? 0,
      metadata.toNodeVisit,
    );
  }
  return visits;
}
