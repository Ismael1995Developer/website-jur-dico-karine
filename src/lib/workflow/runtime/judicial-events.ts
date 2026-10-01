/**
 * Ingestão de JudicialEvent (camada de domínio/transação — sem HTTP).
 *
 * 1. Insere idempotente pelo UNIQUE [processId, dedupeKey] (ON CONFLICT DO
 *    NOTHING). Repetido ⇒ `duplicate: true` com o registro ORIGINAL, sem
 *    mudar o status dele e sem reaplicar nada ("duplicado" é classificação
 *    da TENTATIVA, não do evento).
 * 2. Escolhe o destino avaliando o motor puro (nada persiste na seleção):
 *    filhas vivas primeiro; nenhuma aceita ⇒ raiz. Duas ou mais aceitam ⇒
 *    NEEDS_REVIEW (nunca escolhe arbitrariamente). Caso suspenso que
 *    aceitaria o evento ⇒ NEEDS_REVIEW (o evento é dele e não é desviado
 *    para outra instância). "Suspenso" é EFETIVO: a filha ACTIVE com algum
 *    ancestral PAUSED conta como suspensa (a suspensão é do caso inteiro).
 *    Sem nenhum workflow ⇒ fica RECEIVED.
 * 3. Aplica com dispatch na MESMA transação ⇒ APPLIED + appliedInstanceId
 *    + appliedAt. Falha de dispatch/efeito ⇒ rollback de tudo, inclusive o
 *    próprio evento — nunca fica APPLIED sem transição.
 *
 * Concorrência: o dispatch recebe como expectedLockVersion o lockVersion
 * AVALIADO. Se o caso mudou entre a avaliação e o dispatch, a ingestão
 * inteira é desfeita (WorkflowConcurrencyError, 409) — o evento nunca é
 * aplicado sobre um nó velho, e o retry é seguro (dedupeKey) e reavalia o
 * estado novo. Idem se um ancestral for suspenso nesse intervalo: o
 * dispatch recusa (INSTANCE_PAUSED), tudo volta, e o retry vira revisão.
 */
import type { JudicialEvent, WorkflowInstance } from "@prisma/client";
import { z } from "zod";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { jsonValueSchema, workflowKeySchema } from "../definition/schema";
import type { JsonObject, JsonValue } from "../definition/types";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignal } from "../engine/signals";
import { resolveRuntimeContext } from "./create-instance";
import { dispatchInTx } from "./dispatch";
import { WorkflowRuntimeError } from "./errors";
import { evaluateSignal, type Evaluation } from "./evaluation";
import { normalizeSignal } from "./signal-hash";
import { findPausedAncestor, loadDecisionContext } from "./state-loader";
import type { DispatchResult, RuntimeOptions, Tx } from "./types";

/** Status gravados em JudicialEvent.status por esta camada. */
export const JUDICIAL_EVENT_STATUS = {
  RECEIVED: "RECEIVED",
  NEEDS_REVIEW: "NEEDS_REVIEW",
  APPLIED: "APPLIED",
} as const;

/** `payload` do evento só é copiado para o sinal/histórico se pequeno. */
export const MAX_SIGNAL_EVENT_DATA_BYTES = 8 * 1024;
const MAX_REVIEW_NOTE = 500;
const LIVE_STATUSES = ["ACTIVE", "PAUSED"];

const ingestSchema = z.object({
  processId: z.number().int().positive(),
  /** Vira `eventType` do sinal: mesmo padrão de chave do template. */
  type: workflowKeySchema("type"),
  source: z.enum(["MANUAL", "API"]),
  provider: z.string().trim().min(1).max(64).nullish(),
  externalId: z.string().trim().min(1).max(200).nullish(),
  /** MANUAL: `manual:{requestKey}`; API: `{provider}:{externalId}`. */
  dedupeKey: z.string().trim().min(1).max(300),
  occurredAt: z.date(),
  intimationAt: z.date().nullish(),
  payload: jsonValueSchema.nullish(),
  rawText: z.string().nullish(),
  actorId: z.number().int().positive().nullish(),
});

export type IngestJudicialEventInput = z.input<typeof ingestSchema>;

export interface CandidateEvaluation {
  instanceId: number;
  role: "CHILD" | "ROOT";
  status: string;
  /** lockVersion visto na avaliação (vira expectedLockVersion). */
  lockVersion: number;
  evaluation: Evaluation;
  /** Primeiro ancestral PAUSED (a instância está suspensa por ele), ou
   * `null`. */
  pausedAncestorId: number | null;
  /** Efetivamente suspenso, mas aceitaria o evento se estivesse ativo. */
  pausedMatch: boolean;
}

export type TargetChoice =
  | { kind: "APPLY"; candidate: CandidateEvaluation }
  | { kind: "REVIEW"; reason: string }
  | { kind: "NO_WORKFLOW" };

export interface IngestJudicialEventResult {
  duplicate: boolean;
  outcome: "DUPLICATE" | "RECEIVED" | "NEEDS_REVIEW" | "APPLIED";
  event: JudicialEvent;
  dispatch: DispatchResult | null;
  evaluations: CandidateEvaluation[];
}

const ids = (list: readonly CandidateEvaluation[]) =>
  list.map((c) => `#${c.instanceId}`).join(", ");

const suspendedBy = (c: CandidateEvaluation) =>
  c.pausedAncestorId === null
    ? "está suspenso"
    : `está suspenso (caso #${c.pausedAncestorId} suspenso)`;

/** Regra de seleção (pura). */
export function chooseJudicialEventTarget(
  children: readonly CandidateEvaluation[],
  root: CandidateEvaluation | null,
  eventType: string,
): TargetChoice {
  if (children.length === 0 && !root) return { kind: "NO_WORKFLOW" };

  const matches = children.filter(
    (c) => c.evaluation.accepted || c.pausedMatch,
  );
  if (matches.length > 1) {
    return {
      kind: "REVIEW",
      reason: `AMBIGUOUS: subfluxos ${ids(matches)} aceitam ${eventType}.`,
    };
  }
  if (matches.length === 1) {
    const [only] = matches;
    return only.evaluation.accepted
      ? { kind: "APPLY", candidate: only }
      : {
          kind: "REVIEW",
          reason: `PAUSED: subfluxo #${only.instanceId} ${suspendedBy(only)} e aceitaria ${eventType}.`,
        };
  }
  if (root?.evaluation.accepted) return { kind: "APPLY", candidate: root };
  if (root?.pausedMatch) {
    return {
      kind: "REVIEW",
      reason: `PAUSED: caso #${root.instanceId} está suspenso e aceitaria ${eventType}.`,
    };
  }
  const rejections = [...children, ...(root ? [root] : [])]
    .map(
      (c) =>
        `#${c.instanceId} ${c.evaluation.accepted ? "ACCEPTED" : c.evaluation.code}`,
    )
    .join(", ");
  return {
    kind: "REVIEW",
    reason: `NOT_ACCEPTED: nenhum workflow aceita ${eventType} (${rejections}).`,
  };
}

function eventSignal(
  event: JudicialEvent,
  actorId: number | null,
): WorkflowSignal {
  const data = event.payload as JsonValue | null;
  const small =
    data === null || JSON.stringify(data).length <= MAX_SIGNAL_EVENT_DATA_BYTES;
  const payload: JsonObject = {
    judicialEventId: event.id,
    occurredAt: event.occurredAt.toISOString(),
    intimationAt: event.intimationAt?.toISOString() ?? null,
    provider: event.provider,
    externalId: event.externalId,
    ...(small ? { data } : { dataOmitted: true }),
  };
  return normalizeSignal({
    type: "JUDICIAL_EVENT",
    signalKey: workflowKeys.judicialEvent(event.id),
    eventType: event.type,
    judicialEventId: event.id,
    source: event.source === "API" ? "API" : "USER",
    actorId,
    payload,
  });
}

async function evaluateCandidate(
  tx: Tx,
  instance: WorkflowInstance,
  role: CandidateEvaluation["role"],
  signal: WorkflowSignal,
  now: Date,
): Promise<CandidateEvaluation> {
  const { definition, state } = await loadDecisionContext(tx, instance);
  // Leitura simples (sem trava): quem aplica é o dispatch, que trava os
  // ancestrais e confere de novo.
  const pausedAncestorId = await findPausedAncestor(tx, instance, {
    lock: false,
  });
  // Com ancestral suspenso, nada se move — nem o que a definition da filha
  // permitiria em PAUSED (mesma regra do dispatch).
  const evaluation: Evaluation =
    pausedAncestorId === null
      ? evaluateSignal({ definition, state, signal, now })
      : {
          accepted: false,
          code: "INSTANCE_PAUSED",
          message: `O caso #${pausedAncestorId} (ancestral) está suspenso.`,
        };
  const pausedMatch =
    (state.status === "PAUSED" || pausedAncestorId !== null) &&
    evaluateSignal({
      definition,
      state: { ...state, status: "ACTIVE" },
      signal,
      now,
    }).accepted;
  return {
    instanceId: instance.id,
    role,
    status: instance.status,
    lockVersion: instance.lockVersion,
    evaluation,
    pausedAncestorId,
    pausedMatch,
  };
}

export async function ingestJudicialEvent(
  db: DbClient,
  input: IngestJudicialEventInput,
  options: RuntimeOptions = {},
): Promise<IngestJudicialEventResult> {
  const parsed = ingestSchema.safeParse(input);
  if (!parsed.success) {
    throw new WorkflowRuntimeError(
      "INVALID_JUDICIAL_EVENT",
      `JudicialEvent inválido: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`).join("; ")}`,
    );
  }
  const data = parsed.data;
  const actorId = data.actorId ?? null;
  const runtime = resolveRuntimeContext(options);

  return runInTransaction(db, async (tx) => {
    const process = await tx.process.findUnique({
      where: { id: data.processId },
      select: { id: true },
    });
    if (!process) {
      throw new WorkflowRuntimeError(
        "PROCESS_NOT_FOUND",
        `Process #${data.processId} não existe.`,
        { processId: data.processId },
      );
    }

    const [event] = await tx.judicialEvent.createManyAndReturn({
      data: [
        {
          processId: data.processId,
          type: data.type,
          source: data.source,
          provider: data.provider ?? null,
          externalId: data.externalId ?? null,
          dedupeKey: data.dedupeKey,
          occurredAt: data.occurredAt,
          intimationAt: data.intimationAt ?? null,
          ...(data.payload != null && { payload: data.payload }),
          rawText: data.rawText ?? null,
          status: JUDICIAL_EVENT_STATUS.RECEIVED,
          createdById: actorId,
        },
      ],
      skipDuplicates: true,
    });
    if (!event) {
      const original = await tx.judicialEvent.findUniqueOrThrow({
        where: {
          processId_dedupeKey: {
            processId: data.processId,
            dedupeKey: data.dedupeKey,
          },
        },
      });
      return {
        duplicate: true,
        outcome: "DUPLICATE",
        event: original,
        dispatch: null,
        evaluations: [],
      };
    }

    // Filhas vivas ligadas ao processo (inclusive netas) e o caso raiz dele.
    const childRows = await tx.workflowInstance.findMany({
      where: {
        processId: data.processId,
        parentInstanceId: { not: null },
        status: { in: LIVE_STATUSES },
      },
      orderBy: { id: "asc" },
    });
    const rootRow = await tx.workflowInstance.findUnique({
      where: { rootProcessId: data.processId },
    });
    const signal = eventSignal(event, actorId);
    const children: CandidateEvaluation[] = [];
    for (const row of childRows) {
      children.push(
        await evaluateCandidate(tx, row, "CHILD", signal, runtime.now),
      );
    }
    const root = rootRow
      ? await evaluateCandidate(tx, rootRow, "ROOT", signal, runtime.now)
      : null;
    const evaluations = [...children, ...(root ? [root] : [])];

    const choice = chooseJudicialEventTarget(children, root, event.type);
    if (choice.kind === "NO_WORKFLOW") {
      return {
        duplicate: false,
        outcome: "RECEIVED",
        event,
        dispatch: null,
        evaluations,
      };
    }
    if (choice.kind === "REVIEW") {
      const reviewed = await tx.judicialEvent.update({
        where: { id: event.id },
        data: {
          status: JUDICIAL_EVENT_STATUS.NEEDS_REVIEW,
          reviewNote: choice.reason.slice(0, MAX_REVIEW_NOTE),
        },
      });
      return {
        duplicate: false,
        outcome: "NEEDS_REVIEW",
        event: reviewed,
        dispatch: null,
        evaluations,
      };
    }

    const dispatch = await dispatchInTx(
      tx,
      {
        instanceId: choice.candidate.instanceId,
        signal,
        expectedLockVersion: choice.candidate.lockVersion,
        judicialEventId: event.id,
      },
      runtime,
    );
    if (dispatch.status !== "APPLIED") {
      // signalKey `event:<id>` de um evento recém-criado nunca foi usada.
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `JudicialEvent #${event.id} já constava como aplicado no caso #${choice.candidate.instanceId}.`,
        { judicialEventId: event.id },
      );
    }
    const applied = await tx.judicialEvent.update({
      where: { id: event.id },
      data: {
        status: JUDICIAL_EVENT_STATUS.APPLIED,
        appliedInstanceId: choice.candidate.instanceId,
        appliedAt: runtime.now,
      },
    });
    return {
      duplicate: false,
      outcome: "APPLIED",
      event: applied,
      dispatch,
      evaluations,
    };
  });
}
