/**
 * WorkflowInstance (banco) → WorkflowState (motor). `visits` vem do
 * histórico (metadados de WorkflowTransition — ver metadata.ts) e é
 * conferido contra o `nodeVisit` gravado na instância: divergência é bug de
 * persistência, nunca "consertada" em silêncio.
 */
import type { WorkflowDefinition, WorkflowInstance } from "@prisma/client";
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type { JsonObject } from "../definition/types";
import {
  INSTANCE_STATUSES,
  type InstanceStatus,
  type WorkflowState,
} from "../engine/types";
import {
  assertCanDrive,
  compileStoredDefinition,
  loadDefinitionById,
} from "./definitions";
import { WorkflowRuntimeError } from "./errors";
import { reconstructVisits } from "./metadata";
import type { InstanceRef, Tx } from "./types";

/** Proteção contra ciclo em parentInstanceId (o FK + id crescente já
 * impedem; árvore real tem poucos níveis). */
export const MAX_TREE_DEPTH = 16;

export async function loadInstance(
  tx: Tx,
  instanceId: number,
): Promise<WorkflowInstance> {
  const instance = await tx.workflowInstance.findUnique({
    where: { id: instanceId },
  });
  if (!instance) {
    throw new WorkflowRuntimeError(
      "INSTANCE_NOT_FOUND",
      `WorkflowInstance #${instanceId} não existe.`,
      { instanceId },
    );
  }
  return instance;
}

function isInstanceStatus(value: string): value is InstanceStatus {
  return (INSTANCE_STATUSES as readonly string[]).includes(value);
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function loadWorkflowState(
  tx: Tx,
  instance: WorkflowInstance,
): Promise<WorkflowState> {
  const inconsistent = (message: string) =>
    new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `WorkflowInstance #${instance.id}: ${message}`,
      { instanceId: instance.id },
    );
  if (!isInstanceStatus(instance.status)) {
    throw inconsistent(`status desconhecido "${instance.status}".`);
  }
  if (!isJsonObject(instance.context)) {
    throw inconsistent("context precisa ser um objeto JSON.");
  }

  const history = await tx.workflowTransition.findMany({
    where: { instanceId: instance.id },
    select: { id: true, toNodeKey: true, payload: true },
    orderBy: { id: "asc" },
  });
  const visits = reconstructVisits(history);
  if (visits[instance.currentNodeKey] !== instance.nodeVisit) {
    throw inconsistent(
      `nodeVisit ${instance.nodeVisit} de "${instance.currentNodeKey}" não bate com o histórico (${visits[instance.currentNodeKey] ?? "sem entrada"}).`,
    );
  }

  return {
    instanceId: instance.id,
    status: instance.status,
    currentNodeKey: instance.currentNodeKey,
    boardColumn: instance.boardColumn,
    nodeVisit: instance.nodeVisit,
    visits,
    context: instance.context,
    lockVersion: instance.lockVersion,
  };
}

/** Tudo o que decide() precisa para esta instância: a definition EXATA de
 * `definitionId` (PUBLISHED/RETIRED) e o estado reconstruído. */
export async function loadDecisionContext(
  tx: Tx,
  instance: WorkflowInstance,
): Promise<{
  definitionRow: WorkflowDefinition;
  definition: CompiledWorkflowDefinition;
  state: WorkflowState;
}> {
  const definitionRow = await loadDefinitionById(tx, instance.definitionId);
  assertCanDrive(definitionRow);
  return {
    definitionRow,
    definition: compileStoredDefinition(definitionRow),
    state: await loadWorkflowState(tx, instance),
  };
}

/** Ids dos ancestrais, da RAIZ para baixo. `parentInstanceId` nunca muda
 * depois do INSERT, então leituras simples bastam para montar a cadeia. */
async function ancestorIds(
  tx: Tx,
  instance: WorkflowInstance,
): Promise<number[]> {
  const ids: number[] = [];
  let parentId = instance.parentInstanceId;
  while (parentId !== null) {
    if (ids.length >= MAX_TREE_DEPTH || ids.includes(parentId)) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `WorkflowInstance #${instance.id}: cadeia de parentInstanceId inválida (ciclo ou profundidade > ${MAX_TREE_DEPTH}).`,
        { instanceId: instance.id },
      );
    }
    ids.push(parentId);
    const parent = await tx.workflowInstance.findUniqueOrThrow({
      where: { id: parentId },
      select: { parentInstanceId: true },
    });
    parentId = parent.parentInstanceId;
  }
  return ids.reverse();
}

/**
 * Suspensão é do CASO: uma instância está EFETIVAMENTE suspensa quando ela
 * própria OU qualquer ancestral está PAUSED. O status físico das filhas não
 * muda — quando o ancestral volta a ACTIVE, cada filha retoma exatamente de
 * onde estava (inclusive a que já estava PAUSED por conta própria, que
 * continua PAUSED). Devolve o primeiro ancestral PAUSED (da raiz para
 * baixo) ou `null`.
 *
 * `lock: true` (dispatch): trava os ancestrais com FOR NO KEY UPDATE, da raiz
 * para baixo, ANTES do CAS da própria instância. Sem isso, um dispatch na
 * filha que leu a raiz ACTIVE poderia commitar depois de um SUSPEND
 * concorrente da raiz. Com a trava, ou o SUSPEND espera o dispatch terminar
 * (ordem serial: dispatch → SUSPEND), ou o dispatch espera o SUSPEND e então
 * lê PAUSED. A ordem raiz → folha é a mesma do cancelamento em árvore e do
 * CAS (ancestrais antes da instância), então não forma ciclo de espera. É
 * FOR NO KEY UPDATE, e não FOR SHARE, porque o SUBFLOW_ENDED automático
 * atualiza o pai na mesma transação: duas filhas terminando juntas com trava
 * compartilhada no pai tentariam as duas promovê-la (deadlock). Custo:
 * operações na MESMA árvore de caso serializam — aceitável (a concorrência
 * real por caso é baixa).
 */
export async function findPausedAncestor(
  tx: Tx,
  instance: WorkflowInstance,
  options: { lock: boolean },
): Promise<number | null> {
  const ids = await ancestorIds(tx, instance);
  if (!options.lock) {
    if (ids.length === 0) return null;
    const paused = await tx.workflowInstance.findMany({
      where: { id: { in: ids }, status: "PAUSED" },
      select: { id: true },
    });
    const pausedIds = new Set(paused.map((row) => row.id));
    return ids.find((id) => pausedIds.has(id)) ?? null;
  }
  for (const id of ids) {
    const [row] = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status" FROM "WorkflowInstance" WHERE "id" = ${id}
      FOR NO KEY UPDATE`;
    if (row?.status === "PAUSED") return id;
  }
  return null;
}

export const instanceRef = (row: WorkflowInstance): InstanceRef => ({
  id: row.id,
  clientId: row.clientId,
  attendanceId: row.attendanceId,
  processId: row.processId,
  definitionId: row.definitionId,
});
