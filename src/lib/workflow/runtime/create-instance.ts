/**
 * Criação transacional de WorkflowInstance — núcleo comum do caso raiz
 * (start.ts, com idempotência por requestKey) e do subfluxo (SPAWN_SUBFLOW).
 *
 * `currentNodeKey` não é nullable, então não existe "instância antes do
 * START" no banco: o motor decide o START (inclusive a cadeia AUTO) sobre o
 * estado inicial PURO, e a instância já nasce no estado resultante — depois
 * vêm histórico e efeitos, tudo na mesma transação. Nenhum estado
 * intermediário inválido chega a ser gravado.
 */
import type {
  Prisma,
  WorkflowDefinition,
  WorkflowInstance,
} from "@prisma/client";
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type { JsonObject } from "../definition/types";
import { decide } from "../engine/decide";
import { workflowKeys } from "../engine/keys";
import type { SignalSource, WorkflowSignal } from "../engine/signals";
import { initialWorkflowState, type DecisionResult } from "../engine/types";
import {
  assertCanDrive,
  compileStoredDefinition,
  definitionRef,
} from "./definitions";
import { createEffectRegistry } from "./effect-registry";
import { executeRequestedEffects } from "./effects";
import { instanceStateData, persistSteps } from "./persistence";
import { computeSignalHash, normalizeSignal } from "./signal-hash";
import { instanceRef } from "./state-loader";
import { queueSubflowEnd } from "./subflow-end";
import { cancelDescendantsOfClosedRoot, nextSubflowSequence } from "./subflow";
import type {
  InstanceRef,
  RuntimeContext,
  RuntimeOptions,
  RuntimeServices,
  StartedInstance,
  Tx,
} from "./types";

/** Contexto de UMA operação do runtime (dispatch, START ou ingestão). */
export function resolveRuntimeContext(
  options: RuntimeOptions = {},
): RuntimeContext {
  return {
    now: options.now ?? new Date(),
    handlers: options.handlers ?? createEffectRegistry(),
    subflowEnds: [],
  };
}

export interface InstanceSpec {
  definition: WorkflowDefinition;
  clientId: number;
  attendanceId: number | null;
  processId: number | null;
  parent: { id: number; subflowKey: string; sequence: number } | null;
  startedVia: string;
  context: JsonObject;
  actorId: number | null;
  source: SignalSource;
  payload?: JsonObject;
}

/** START decidido (puro) e a linha a inserir — ainda nada gravado. */
export interface PlannedStart {
  spec: InstanceSpec;
  /** Definition compilada que decidiu o START (vai para os handlers). */
  compiled: CompiledWorkflowDefinition;
  signal: WorkflowSignal;
  signalHash: string;
  decision: DecisionResult;
  data: Prisma.WorkflowInstanceCreateManyInput;
}

export function planStart(
  spec: InstanceSpec,
  runtime: RuntimeContext,
): PlannedStart {
  const signal = normalizeSignal({
    type: "START",
    signalKey: workflowKeys.start(),
    source: spec.source,
    actorId: spec.actorId,
    payload: spec.payload,
  });
  const compiled = compileStoredDefinition(spec.definition);
  const decision = decide({
    definition: compiled,
    state: initialWorkflowState(spec.context),
    signal,
    now: runtime.now,
  });
  return {
    spec,
    compiled,
    signal,
    signalHash: computeSignalHash(signal),
    decision,
    data: {
      ...instanceStateData(decision, {
        now: runtime.now,
        actorId: spec.actorId,
      }),
      nodeEnteredAt: runtime.now,
      definitionId: spec.definition.id,
      clientId: spec.clientId,
      attendanceId: spec.attendanceId,
      processId: spec.processId,
      rootProcessId: spec.parent ? null : spec.processId,
      parentInstanceId: spec.parent?.id ?? null,
      subflowKey: spec.parent?.subflowKey ?? null,
      sequence: spec.parent?.sequence ?? 1,
      startedVia: spec.startedVia,
    },
  };
}

/** Histórico + efeitos de uma instância recém-inserida por `planStart`. */
export async function completeStart(
  tx: Tx,
  plan: PlannedStart,
  instance: WorkflowInstance,
  runtime: RuntimeContext,
  options: { startRequestHash?: string | null } = {},
): Promise<StartedInstance> {
  const { spec, decision } = plan;
  const steps = await persistSteps(tx, {
    instanceId: instance.id,
    decision,
    rootSignal: plan.signal,
    signalHash: plan.signalHash,
    definitionId: spec.definition.id,
    startRequestHash: options.startRequestHash,
  });
  const owner = instanceRef(instance);
  const effects = await executeRequestedEffects(tx, {
    instance: owner,
    definition: definitionRef(spec.definition),
    compiled: plan.compiled,
    steps,
    actorId: spec.actorId,
    runtime,
    services: runtimeServices(tx, runtime, owner, spec.actorId),
  });
  // Caso raiz cujo START já termina em END: o que ele disparou não fica vivo.
  await cancelDescendantsOfClosedRoot(tx, {
    instance,
    decision,
    now: runtime.now,
    actorId: spec.actorId,
  });
  // Subfluxo cuja cadeia de START já termina em END: o pai é avisado ao fim
  // da operação corrente (ver subflow-end.ts).
  queueSubflowEnd(runtime, {
    instance,
    decision,
    steps,
    actorId: spec.actorId,
  });
  return {
    instance,
    transitions: steps.map(({ transition }) => transition),
    effects,
    decision,
  };
}

/** START de SUBFLUXO: sem requestKey — a idempotência vem do ledger do pai
 * (SPAWN_SUBFLOW claim-once) e do UNIQUE [pai, subflowKey, sequence]. */
async function startSubflowInTx(
  tx: Tx,
  spec: InstanceSpec,
  runtime: RuntimeContext,
): Promise<StartedInstance> {
  const plan = planStart(spec, runtime);
  const instance = await tx.workflowInstance.create({ data: plan.data });
  return completeStart(tx, plan, instance, runtime);
}

/** Serviços que os handlers recebem, amarrados à instância dona do efeito. */
export function runtimeServices(
  tx: Tx,
  runtime: RuntimeContext,
  owner: InstanceRef,
  actorId: number | null,
): RuntimeServices {
  return {
    async spawnChild({ definition, subflowKey, spawnRef, context }) {
      assertCanDrive(definition);
      const sequence = await nextSubflowSequence(tx, owner.id, subflowKey);
      const child = await startSubflowInTx(
        tx,
        {
          definition,
          // Herda do pai; rootProcessId fica NULL (só o caso raiz o usa).
          clientId: owner.clientId,
          attendanceId: owner.attendanceId,
          processId: owner.processId,
          parent: { id: owner.id, subflowKey, sequence },
          startedVia: "SUBFLOW",
          // Só o que a definition do pai declarou (subflow.context).
          context,
          actorId,
          source: "SYSTEM",
          payload: { parentInstanceId: owner.id, spawnRef },
        },
        runtime,
      );
      return child.instance;
    },
  };
}
