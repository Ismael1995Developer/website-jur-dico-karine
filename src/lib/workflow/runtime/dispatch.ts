/**
 * dispatchWorkflow — aplica UM sinal a uma instância existente, atômico:
 *
 *   1. carrega a instância e normaliza o sinal (signalHash);
 *   2. idempotência: signalKey já aplicada? mesmo hash ⇒ ALREADY_APPLIED
 *      (nada roda de novo); hash diferente ⇒ IDEMPOTENCY_KEY_REUSED. Checada
 *      ANTES do expectedLockVersion: retry legítimo após commit responde
 *      ALREADY_APPLIED mesmo com a tela defasada;
 *   3. expectedLockVersion (se informado) ≠ banco ⇒ concorrência;
 *   4. suspensão do CASO: algum ancestral PAUSED ⇒ INSTANCE_PAUSED (os
 *      ancestrais ficam travados até o fim da transação — state-loader.ts);
 *   5. definition EXATA de `definitionId` (PUBLISHED/RETIRED) + estado
 *      reconstruído do histórico; decide() (puro);
 *   6. CAS do lockVersion — antes de qualquer histórico/efeito;
 *   7. uma WorkflowTransition por passo; 8. ledger + handlers;
 *   9. raiz chegou a END ⇒ descendentes vivos cancelados (subflow.ts);
 *  10. conclusões de subfluxo provocadas pela operação são entregues aos
 *      pais como SUBFLOW_ENDED (subflow-end.ts), em cascata.
 *
 * Qualquer erro desfaz tudo (inclusive o CAS). Com TransactionClient,
 * compõe a transação do chamador (sem transação aninhada).
 *
 * Fronteira pública: `dispatchWorkflow` é a ÚNICA entrada de sinais vindos
 * de fora (UI, rotas, integrações) e recusa os sinais que só o runtime
 * produz — SUBFLOW_ENDED ⇒ INTERNAL_SIGNAL_ONLY. Os núcleos sem essa
 * checagem não saem por index.ts: `applySignalInTx` é usado só pela entrega
 * automática de SUBFLOW_ENDED (`drainSubflowEnds`); `dispatchInTx`, pelo
 * próprio `dispatchWorkflow` (depois da checagem) e pela ingestão de
 * JudicialEvent, que monta o próprio sinal JUDICIAL_EVENT.
 *
 * START não precisa de bloqueio aqui: criar caso é só startWorkflowInstance.
 * Toda instância gravada já passou pelo START (currentNodeKey nunca é nulo),
 * então um START novo é recusado pela engine (ALREADY_STARTED), e a
 * reprodução idêntica do START original responde ALREADY_APPLIED sem gravar
 * nada — nenhum START inicia ou altera caso por esta via.
 */
import type { WorkflowInstance } from "@prisma/client";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { decide } from "../engine/decide";
import {
  WorkflowConcurrencyError,
  WorkflowSignalNotAcceptedError,
} from "../engine/errors";
import type { WorkflowSignal } from "../engine/signals";
import { resolveRuntimeContext, runtimeServices } from "./create-instance";
import { definitionRef } from "./definitions";
import { executeRequestedEffects } from "./effects";
import { WorkflowRuntimeError } from "./errors";
import { evaluateSignal } from "./evaluation";
import { readTransitionMetadata } from "./metadata";
import {
  compareAndSwapInstance,
  instanceStateData,
  persistSteps,
} from "./persistence";
import { computeSignalHash, normalizeSignal } from "./signal-hash";
import {
  findPausedAncestor,
  instanceRef,
  loadDecisionContext,
  loadInstance,
} from "./state-loader";
import { cancelDescendantsOfClosedRoot } from "./subflow";
import {
  MAX_SUBFLOW_END_PROPAGATIONS,
  findSpawnOf,
  isAwaitedBy,
  queueSubflowEnd,
  subflowEndedSignal,
} from "./subflow-end";
import type {
  AlreadyApplied,
  AppliedSignal,
  DispatchInput,
  DispatchResult,
  PendingSubflowEnd,
  RuntimeContext,
  RuntimeOptions,
  SubflowEndPropagation,
  Tx,
} from "./types";

/**
 * Sinal já registrado nesta instância? `null` = não; ALREADY_APPLIED = mesmo
 * conteúdo; outro conteúdo com a mesma chave ⇒ IDEMPOTENCY_KEY_REUSED (o
 * hash só existe no passo raiz: uma chave que coincide com a de um passo
 * AUTO também é reuso).
 */
async function findPreviousApplication(
  tx: Tx,
  instance: WorkflowInstance,
  signal: WorkflowSignal,
  signalHash: string,
): Promise<AlreadyApplied | null> {
  const previous = await tx.workflowTransition.findUnique({
    where: {
      instanceId_signalKey: {
        instanceId: instance.id,
        signalKey: signal.signalKey,
      },
    },
    select: { id: true, payload: true },
  });
  if (!previous) return null;
  const metadata = readTransitionMetadata(previous.payload);
  if (metadata?.stepIndex === 0 && metadata.signalHash === signalHash) {
    return {
      status: "ALREADY_APPLIED",
      instance,
      originalTransitionId: previous.id,
    };
  }
  throw new WorkflowRuntimeError(
    "IDEMPOTENCY_KEY_REUSED",
    `signalKey "${signal.signalKey}" já foi usada no caso #${instance.id} com outro conteúdo.`,
    {
      instanceId: instance.id,
      signalKey: signal.signalKey,
      transitionId: previous.id,
    },
  );
}

/** Caso suspenso trava a árvore inteira — inclusive RESUME e encerramentos
 * permitidos em PAUSED: quem controla a suspensão é o ancestral. */
async function assertNoPausedAncestor(tx: Tx, instance: WorkflowInstance) {
  const pausedAncestorId = await findPausedAncestor(tx, instance, {
    lock: true,
  });
  if (pausedAncestorId !== null) {
    throw new WorkflowSignalNotAcceptedError(
      "INSTANCE_PAUSED",
      `Caso suspenso: o caso #${pausedAncestorId} (ancestral de #${instance.id}) está PAUSED — nenhum subfluxo dele se move até o RESUME.`,
      { instanceId: instance.id, pausedAncestorId },
    );
  }
}

/**
 * Núcleo do dispatch: aplica o sinal a UMA instância. Conclusões de
 * subfluxo que ele provocar ficam em `runtime.subflowEnds` — quem entrega é
 * `drainSubflowEnds`, no fim da operação.
 */
async function applySignalInTx(
  tx: Tx,
  input: DispatchInput,
  runtime: RuntimeContext,
): Promise<AppliedSignal | AlreadyApplied> {
  const signal = normalizeSignal(input.signal);
  const signalHash = computeSignalHash(signal);
  const instance = await loadInstance(tx, input.instanceId);

  const previous = await findPreviousApplication(
    tx,
    instance,
    signal,
    signalHash,
  );
  if (previous) return previous;

  if (
    input.expectedLockVersion != null &&
    input.expectedLockVersion !== instance.lockVersion
  ) {
    throw new WorkflowConcurrencyError();
  }
  await assertNoPausedAncestor(tx, instance);

  const { definitionRow, definition, state } = await loadDecisionContext(
    tx,
    instance,
  );
  const decision = decide({ definition, state, signal, now: runtime.now });
  const actorId = signal.actorId ?? null;

  try {
    await compareAndSwapInstance(
      tx,
      instance.id,
      instance.lockVersion,
      instanceStateData(decision, { now: runtime.now, actorId }),
    );
  } catch (error) {
    // Perdeu o CAS para outra transação (já commitada — o UPDATE esperou
    // por ela). Se foi o MESMO sinal (duplo clique/retry simultâneo), a
    // resposta certa é ALREADY_APPLIED, não 409.
    if (error instanceof WorkflowConcurrencyError) {
      const winner = await findPreviousApplication(
        tx,
        await loadInstance(tx, instance.id),
        signal,
        signalHash,
      );
      if (winner) return winner;
    }
    throw error;
  }

  const steps = await persistSteps(tx, {
    instanceId: instance.id,
    decision,
    rootSignal: signal,
    signalHash,
    definitionId: definitionRow.id,
    judicialEventId: input.judicialEventId,
  });
  const owner = instanceRef(instance);
  const effects = await executeRequestedEffects(tx, {
    instance: owner,
    definition: definitionRef(definitionRow),
    compiled: definition,
    steps,
    actorId,
    runtime,
    services: runtimeServices(tx, runtime, owner, actorId),
  });
  await cancelDescendantsOfClosedRoot(tx, {
    instance,
    decision,
    now: runtime.now,
    actorId,
  });
  queueSubflowEnd(runtime, { instance, decision, steps, actorId });

  return {
    status: "APPLIED",
    instance: await loadInstance(tx, instance.id),
    transitions: steps.map(({ transition }) => transition),
    effects,
    decision,
  };
}

/** Entrega UMA conclusão de filha ao pai (ver subflow-end.ts). */
async function deliverSubflowEnd(
  tx: Tx,
  pending: PendingSubflowEnd,
  runtime: RuntimeContext,
): Promise<SubflowEndPropagation> {
  const parent = await loadInstance(tx, pending.parentInstanceId);
  const spawn = await findSpawnOf(tx, pending);
  const signal = subflowEndedSignal(pending, spawn.effectKey);
  const delivery = {
    childInstanceId: pending.childInstanceId,
    parentInstanceId: parent.id,
    signalKey: signal.signalKey,
    spawnRef: spawn.effectKey,
    outcome: pending.closeReason,
  };

  if (!isAwaitedBy(parent, spawn.effectKey)) {
    // O pai não espera mais esta filha ("dispara e segue", ou já saiu do nó
    // SUBFLOW por outro caminho): só anda se alguma transição dele aceitar o
    // sinal (ex.: global SUBFLOW_ENDED). Rejeição aqui é resposta normal —
    // nada é gravado no pai e a conclusão da filha segue valendo.
    const { definition, state } = await loadDecisionContext(tx, parent);
    const evaluation = evaluateSignal({
      definition,
      state,
      signal,
      now: runtime.now,
    });
    if (!evaluation.accepted) {
      return { ...delivery, status: "NOT_ACCEPTED", transitionIds: [] };
    }
  }

  const result = await applySignalInTx(
    tx,
    { instanceId: parent.id, signal },
    runtime,
  );
  return {
    ...delivery,
    status: result.status,
    transitionIds:
      result.status === "APPLIED" ? result.transitions.map((t) => t.id) : [],
  };
}

/**
 * Entrega, em ordem de chegada, todas as conclusões de subfluxo pendentes da
 * operação — inclusive as que as próprias entregas geram (pai que também
 * chega a END ⇒ avô). Iterativo, na mesma transação, com teto.
 */
export async function drainSubflowEnds(
  tx: Tx,
  runtime: RuntimeContext,
): Promise<SubflowEndPropagation[]> {
  const delivered: SubflowEndPropagation[] = [];
  for (
    let pending = runtime.subflowEnds.shift();
    pending;
    pending = runtime.subflowEnds.shift()
  ) {
    if (delivered.length >= MAX_SUBFLOW_END_PROPAGATIONS) {
      throw new WorkflowRuntimeError(
        "SUBFLOW_PROPAGATION_LIMIT",
        `Mais de ${MAX_SUBFLOW_END_PROPAGATIONS} conclusões de subfluxo numa única operação (a partir do subfluxo #${pending.childInstanceId}): verifique se as definitions não se realimentam.`,
        { childInstanceId: pending.childInstanceId },
      );
    }
    delivered.push(await deliverSubflowEnd(tx, pending, runtime));
  }
  return delivered;
}

/** Dispatch completo de uma operação: o sinal + as conclusões de subfluxo
 * que ele provocou. */
export async function dispatchInTx(
  tx: Tx,
  input: DispatchInput,
  runtime: RuntimeContext,
): Promise<DispatchResult> {
  const result = await applySignalInTx(tx, input, runtime);
  if (result.status !== "APPLIED") return result;
  const subflowEnds = await drainSubflowEnds(tx, runtime);
  return {
    ...result,
    // Uma entrega em cascata pode ter movido a própria instância (ex.: um
    // filho que já nasce encerrado devolve SUBFLOW_ENDED a ela).
    instance:
      subflowEnds.length > 0
        ? await loadInstance(tx, result.instance.id)
        : result.instance,
    subflowEnds,
  };
}

/**
 * Sinais que só o PRÓPRIO runtime produz. SUBFLOW_ENDED nasce da conclusão
 * real de uma filha (ledger SPAWN do pai); aceitá-lo de fora deixaria UI,
 * rota, integração ou API judicial fabricar a conclusão de um subfluxo.
 */
const INTERNAL_ONLY_SIGNALS: ReadonlySet<WorkflowSignal["type"]> = new Set([
  "SUBFLOW_ENDED",
]);

/** Dispatch PÚBLICO: sinais vindos de fora do runtime. */
export async function dispatchWorkflow(
  db: DbClient,
  input: DispatchInput,
  options: RuntimeOptions = {},
): Promise<DispatchResult> {
  // Tipo checado no sinal NORMALIZADO (entrada malformada continua sendo
  // INVALID_SIGNAL); o núcleo normaliza de novo — é idempotente.
  const signal = normalizeSignal(input.signal);
  if (INTERNAL_ONLY_SIGNALS.has(signal.type)) {
    throw new WorkflowRuntimeError(
      "INTERNAL_SIGNAL_ONLY",
      `${signal.type} é sinal interno do runtime: a conclusão de um subfluxo é entregue ao pai automaticamente quando a filha termina.`,
      { type: signal.type, instanceId: input.instanceId },
    );
  }
  const runtime = resolveRuntimeContext(options);
  return runInTransaction(db, (tx) =>
    dispatchInTx(tx, { ...input, signal }, runtime),
  );
}
