/**
 * Tarefa do workflow = LegalAction criada por um CREATE_TASK. A ligação é o
 * ledger: WorkflowEffect(kind CREATE_TASK, effectKey = taskRef, target
 * LEGAL_ACTION/id). O NÓ da tarefa vem da WorkflowTransition do efeito
 * (`toNodeKey` do passo que entrou na TASK) e a semântica (capability,
 * assigneeRole) da metadata desse nó na definition IMUTÁVEL da instância —
 * nunca de interpretar a string do taskRef.
 */
import type { WorkflowNode } from "@/lib/workflow/definition/schema";
import type { CompiledWorkflowDefinition } from "@/lib/workflow/definition/compile";
import {
  WorkflowRuntimeError,
  compileStoredDefinition,
  type Tx,
} from "@/lib/workflow/runtime";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import type { AssignmentSnapshotEntry } from "./assignee";
import { resolveAssigneeFromSnapshot } from "./assignee";
import { LEGAL_ACTION_TARGET, isCaseRole, type CaseRole } from "./constants";

export interface NodeResponsibility {
  capability: string;
  assigneeRole: CaseRole;
}

/** metadata `{ capability, assigneeRole }` de um nó TASK/DECISION. O
 * validator do bundle garante isso em toda definition publicada; ausência
 * aqui é inconsistência, nunca um papel "adivinhado". */
export function readNodeResponsibility(node: WorkflowNode): NodeResponsibility {
  const metadata = (node as { metadata?: Record<string, unknown> }).metadata;
  const capability = metadata?.capability;
  const assigneeRole = metadata?.assigneeRole;
  if (typeof capability !== "string" || !isCaseRole(assigneeRole)) {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Nó "${node.key}" sem metadata de responsabilidade válida ({ capability, assigneeRole }).`,
      { nodeKey: node.key },
    );
  }
  return { capability, assigneeRole };
}

/** Compila cada definition uma vez por operação (definitions publicadas são
 * imutáveis). */
export class DefinitionCache {
  private readonly cache = new Map<number, CompiledWorkflowDefinition>();
  constructor(private readonly tx: Tx) {}

  async get(definitionId: number): Promise<CompiledWorkflowDefinition> {
    const cached = this.cache.get(definitionId);
    if (cached) return cached;
    const row = await this.tx.workflowDefinition.findUnique({
      where: { id: definitionId },
    });
    if (!row) {
      throw new WorkflowRuntimeError(
        "DEFINITION_NOT_FOUND",
        `WorkflowDefinition #${definitionId} não existe.`,
        { definitionId },
      );
    }
    const compiled = compileStoredDefinition(row);
    this.cache.set(definitionId, compiled);
    return compiled;
  }
}

export interface WorkflowTaskRef {
  actionId: number;
  instanceId: number;
  /** effectKey do CREATE_TASK — é o que volta no TASK_COMPLETED. */
  taskRef: string;
  node: WorkflowNode;
  responsibility: NodeResponsibility;
}

function nodeOrThrow(
  compiled: CompiledWorkflowDefinition,
  nodeKey: string,
  actionId: number,
): WorkflowNode {
  const node = compiled.nodes.get(nodeKey);
  if (!node || node.type !== "TASK") {
    throw new WorkflowRuntimeError(
      "STATE_INCONSISTENT",
      `Ação #${actionId}: o ledger aponta o nó "${nodeKey}", que não é TASK em "${compiled.key}" v${compiled.version}.`,
      { actionId, nodeKey },
    );
  }
  return node;
}

/** CREATE_TASK que criou a ação (ou null se o ledger não a conhece). */
export async function findTaskOfAction(
  tx: Tx,
  args: { instanceId: number; definitionId: number; actionId: number },
  definitions: DefinitionCache = new DefinitionCache(tx),
): Promise<WorkflowTaskRef | null> {
  const effect = await tx.workflowEffect.findFirst({
    where: {
      instanceId: args.instanceId,
      kind: "CREATE_TASK",
      targetType: LEGAL_ACTION_TARGET,
      targetId: args.actionId,
    },
    select: {
      effectKey: true,
      transition: { select: { toNodeKey: true } },
    },
  });
  if (!effect) return null;
  const compiled = await definitions.get(args.definitionId);
  const node = nodeOrThrow(
    compiled,
    effect.transition.toNodeKey,
    args.actionId,
  );
  return {
    actionId: args.actionId,
    instanceId: args.instanceId,
    taskRef: effect.effectKey,
    node,
    responsibility: readNodeResponsibility(node),
  };
}

export interface OpenWorkflowTask {
  actionId: number;
  instanceId: number;
  responsibleId: number | null;
  assigneeRole: CaseRole;
}

/** Tarefas ainda abertas (etapa não terminal) de toda a árvore do caso, com
 * o papel pedido pelo nó de cada uma. */
export async function listOpenTasksOfTree(
  tx: Tx,
  treeIds: readonly number[],
): Promise<OpenWorkflowTask[]> {
  const actions = await tx.legalAction.findMany({
    where: {
      workflowInstanceId: { in: [...treeIds] },
      stage: { key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] } },
    },
    select: {
      id: true,
      responsibleId: true,
      workflowInstanceId: true,
      workflowInstance: { select: { definitionId: true } },
    },
    orderBy: { id: "asc" },
  });
  const definitions = new DefinitionCache(tx);
  const tasks: OpenWorkflowTask[] = [];
  for (const action of actions) {
    const task = await findTaskOfAction(
      tx,
      {
        instanceId: action.workflowInstanceId!,
        definitionId: action.workflowInstance!.definitionId,
        actionId: action.id,
      },
      definitions,
    );
    if (!task) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `Ação #${action.id} é tarefa do caso #${action.workflowInstanceId}, mas nenhum CREATE_TASK do ledger aponta para ela.`,
        { actionId: action.id, instanceId: action.workflowInstanceId },
      );
    }
    tasks.push({
      actionId: action.id,
      instanceId: task.instanceId,
      responsibleId: action.responsibleId,
      assigneeRole: task.responsibility.assigneeRole,
    });
  }
  return tasks;
}

export interface TaskReassignment {
  actionId: number;
  from: number | null;
  to: number | null;
}

/**
 * Reatribuição depois de uma troca de responsável: só muda a tarefa cujo
 * `responsibleId` AINDA é o que o resolver dava antes da troca (atribuição
 * automática). Quem foi delegado manualmente no Kanban fica como está.
 */
export function planTaskReassignments(
  tasks: readonly OpenWorkflowTask[],
  before: readonly AssignmentSnapshotEntry[],
  after: readonly AssignmentSnapshotEntry[],
): TaskReassignment[] {
  const plan: TaskReassignment[] = [];
  for (const task of tasks) {
    const previous = resolveAssigneeFromSnapshot(before, task.assigneeRole);
    const next = resolveAssigneeFromSnapshot(after, task.assigneeRole);
    if (
      task.responsibleId === previous.responsibleId &&
      next.responsibleId !== previous.responsibleId
    ) {
      plan.push({
        actionId: task.actionId,
        from: task.responsibleId,
        to: next.responsibleId,
      });
    }
  }
  return plan;
}
