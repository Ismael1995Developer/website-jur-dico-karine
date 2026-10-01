/**
 * startWorkflowInstance — cria um caso RAIZ (Rodada 4: "Abrir caso" no
 * Atendimento), idempotente por `requestKey`.
 *
 * O caso nasce ANTES de existir Process (rootProcessId nulo) e um mesmo
 * atendimento pode abrir vários casos — nenhum dos dois serve de chave. A
 * borda envia uma requestKey estável por intenção; ela vai para
 * WorkflowInstance.startRequestKey (UNIQUE) e o hash da intenção
 * (computeStartRequestHash) para os metadados da transição START.
 *
 * Ordem: (1) caso com esta requestKey já existe? hash igual ⇒
 * ALREADY_STARTED; diferente ⇒ START_REQUEST_KEY_REUSED (409). (2) Senão, o
 * START é decidido (puro) e a instância é REIVINDICADA com INSERT ... ON
 * CONFLICT DO NOTHING RETURNING. Corrida de dois STARTs com a mesma chave: o
 * segundo INSERT espera o primeiro terminar; se ele commitou, o conflito é
 * ignorado sem erro (0 linhas — nenhum P2002, a transação segue válida) e a
 * busca por requestKey, repetida, já enxerga o vencedor ⇒ resposta do passo
 * (1). Se o primeiro desfez, o segundo insere normalmente. O UNIQUE é a
 * garantia final; nunca há catch de erro de unique numa transação abortada.
 * Isso vale no isolamento padrão (READ COMMITTED); em isolamento mais
 * forte, o próprio PostgreSQL rejeita a segunda como falha de
 * serialização — que o chamador repete.
 *
 * `beforeStartEffects` (opcional): roda só quando ESTA chamada criou a
 * instância — logo depois do INSERT reivindicado, antes de histórico e
 * efeitos do START, na mesma transação. Nunca no ALREADY_STARTED.
 */
import type { WorkflowInstance } from "@prisma/client";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { WorkflowConcurrencyError } from "../engine/errors";
import { workflowKeys } from "../engine/keys";
import {
  completeStart,
  planStart,
  resolveRuntimeContext,
} from "./create-instance";
import { assertCanStartRoot, loadDefinitionById } from "./definitions";
import { drainSubflowEnds } from "./dispatch";
import { WorkflowRuntimeError } from "./errors";
import { readTransitionMetadata } from "./metadata";
import {
  computeStartRequestHash,
  type StartRequestIdentity,
} from "./signal-hash";
import { loadInstance } from "./state-loader";
import type {
  StartOptions,
  StartResult,
  StartWorkflowInput,
  Tx,
} from "./types";

const MAX_REQUEST_KEY = 200;

type AlreadyStarted = Extract<StartResult, { status: "ALREADY_STARTED" }>;

function startRequest(input: StartWorkflowInput): {
  requestKey: string;
  identity: StartRequestIdentity;
} {
  const requestKey =
    typeof input.requestKey === "string" ? input.requestKey.trim() : "";
  if (requestKey.length === 0 || requestKey.length > MAX_REQUEST_KEY) {
    throw new WorkflowRuntimeError(
      "INVALID_START_REQUEST",
      `requestKey é obrigatória (1–${MAX_REQUEST_KEY} caracteres): a borda gera uma chave estável por intenção de abrir caso.`,
    );
  }
  const actorId = input.actorId ?? null;
  return {
    requestKey,
    identity: {
      definitionId: input.definitionId,
      clientId: input.clientId,
      attendanceId: input.attendanceId ?? null,
      processId: input.processId ?? null,
      startedVia: input.startedVia,
      context: input.context ?? {},
      actorId,
      source: input.source ?? (actorId !== null ? "USER" : "SYSTEM"),
      payload: input.payload ?? null,
    },
  };
}

/** Passo (1): caso já iniciado com esta requestKey? */
async function findStartedByKey(
  tx: Tx,
  requestKey: string,
  startRequestHash: string,
): Promise<AlreadyStarted | null> {
  const instance = await tx.workflowInstance.findUnique({
    where: { startRequestKey: requestKey },
  });
  if (!instance) return null;
  const start = await tx.workflowTransition.findUnique({
    where: {
      instanceId_signalKey: {
        instanceId: instance.id,
        signalKey: workflowKeys.start(),
      },
    },
    select: { id: true, payload: true },
  });
  const original = start
    ? readTransitionMetadata(start.payload)?.startRequestHash
    : null;
  if (!start || !original) {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Caso #${instance.id} tem startRequestKey, mas o START dele não guarda o hash da requisição.`,
      { instanceId: instance.id },
    );
  }
  if (original !== startRequestHash) {
    throw new WorkflowRuntimeError(
      "START_REQUEST_KEY_REUSED",
      `requestKey "${requestKey}" já abriu o caso #${instance.id} com outro conteúdo.`,
      { requestKey, instanceId: instance.id, transitionId: start.id },
    );
  }
  return {
    status: "ALREADY_STARTED",
    instance,
    originalTransitionId: start.id,
  };
}

async function assertNoRootFor(tx: Tx, processId: number | null) {
  if (processId === null) return;
  const existing = await tx.workflowInstance.findUnique({
    where: { rootProcessId: processId },
    select: { id: true },
  });
  if (existing) {
    throw new WorkflowRuntimeError(
      "ROOT_ALREADY_EXISTS",
      `O processo #${processId} já tem caso raiz (#${existing.id}).`,
      { processId, instanceId: existing.id },
    );
  }
}

/**
 * Aceita PrismaClient (abre transação) ou TransactionClient (compõe a do
 * chamador).
 */
export async function startWorkflowInstance(
  db: DbClient,
  input: StartWorkflowInput,
  options: StartOptions = {},
): Promise<StartResult> {
  const { requestKey, identity } = startRequest(input);
  const startRequestHash = computeStartRequestHash(identity);
  const runtime = resolveRuntimeContext(options);

  return runInTransaction(db, async (tx) => {
    const existing = await findStartedByKey(tx, requestKey, startRequestHash);
    if (existing) return existing;

    const definition = await loadDefinitionById(tx, identity.definitionId);
    assertCanStartRoot(definition);
    await assertNoRootFor(tx, identity.processId);

    const plan = planStart(
      {
        definition,
        clientId: identity.clientId,
        attendanceId: identity.attendanceId,
        processId: identity.processId,
        parent: null,
        startedVia: identity.startedVia,
        context: identity.context,
        actorId: identity.actorId,
        source: identity.source,
        payload: identity.payload ?? undefined,
      },
      runtime,
    );
    const [claimed]: WorkflowInstance[] =
      await tx.workflowInstance.createManyAndReturn({
        data: [{ ...plan.data, startRequestKey: requestKey }],
        skipDuplicates: true,
      });
    if (!claimed) {
      // Outra transação commitou um conflito enquanto este INSERT esperava.
      const winner = await findStartedByKey(tx, requestKey, startRequestHash);
      if (winner) return winner;
      await assertNoRootFor(tx, identity.processId); // UNIQUE rootProcessId
      throw new WorkflowConcurrencyError();
    }

    // Instância NOVA desta chamada: o gancho roda antes de qualquer efeito.
    if (options.beforeStartEffects) {
      await options.beforeStartEffects(tx, claimed);
    }
    const started = await completeStart(tx, plan, claimed, runtime, {
      startRequestHash,
    });
    const subflowEnds = await drainSubflowEnds(tx, runtime);
    return {
      status: "STARTED",
      ...started,
      instance:
        subflowEnds.length > 0
          ? await loadInstance(tx, claimed.id)
          : started.instance,
      subflowEnds,
    };
  });
}
