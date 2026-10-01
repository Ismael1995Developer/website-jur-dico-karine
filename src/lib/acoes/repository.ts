import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import {
  dateOnlyRange,
  isPastDateOnly,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { recordAudit } from "@/lib/audit";
import { parseBrazilDate } from "@/lib/acordos/status";
import { CaseError } from "@/lib/casos/errors";
import {
  ACTIVE_CHECKLIST_ITEM,
  planChecklistSync,
  syncLegalActionChecklist,
  type ChecklistPlanGuard,
} from "./checklist-sync";
import type {
  LegalActionCreateInput,
  LegalActionFilters,
  LegalActionStageCreateInput,
  LegalActionStageUpdateInput,
  LegalActionUpdateInput,
} from "./validation";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "./types";
import { TERMINAL_ACTION_STAGE_KEYS } from "./constants";

const PAGE_SIZE = 20;
const KANBAN_LIMIT = 500;
const TERMINAL_STAGE_KEYS: string[] = [...TERMINAL_ACTION_STAGE_KEYS];

export class LegalActionError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const actionInclude = {
  client: { select: { name: true, company: true } },
  process: { select: { processNumber: true } },
  responsible: { select: { name: true } },
  stage: true,
  // Lista operacional: item removido (remoção lógica) fica só no histórico.
  checklist: {
    where: ACTIVE_CHECKLIST_ITEM,
    orderBy: [{ position: "asc" as const }, { id: "asc" as const }],
  },
  documents: { select: { id: true, title: true } },
} satisfies Prisma.LegalActionInclude;

type ActionWithRelations = Prisma.LegalActionGetPayload<{
  include: typeof actionInclude;
}>;

function stageDTO(stage: ActionWithRelations["stage"]): LegalActionStageDTO {
  return {
    id: stage.id,
    key: stage.key,
    name: stage.name,
    color: stage.color,
    sortOrder: stage.sortOrder,
    active: stage.active,
  };
}

function toDTO(action: ActionWithRelations): LegalActionDTO {
  return {
    id: action.id,
    title: action.title,
    actionType: action.actionType,
    clientId: action.clientId,
    clientName: action.client.name,
    company: action.client.company,
    contractSignedAt: action.contractSignedAt?.toISOString() ?? null,
    processId: action.processId,
    processNumber: action.process?.processNumber ?? null,
    responsibleId: action.responsibleId,
    responsibleName: action.responsible?.name ?? null,
    priority: action.priority as LegalActionDTO["priority"],
    dueDate: action.dueDate?.toISOString() ?? null,
    description: action.description,
    notes: action.notes,
    stage: stageDTO(action.stage),
    checklist: action.checklist.map((item) => ({
      id: item.id,
      title: item.title,
      completed: item.completed,
      position: item.position,
      required: item.required,
      completedAt: item.completedAt?.toISOString() ?? null,
      completedById: item.completedById,
    })),
    documents: action.documents,
    workflowInstanceId: action.workflowInstanceId ?? null,
    // Prazo da ação é DIA CIVIL: atrasada só a partir do dia seguinte em SP
    // (antes, `dueDate < agora` marcava atraso ao meio-dia do vencimento).
    isLate:
      isPastDateOnly(action.dueDate) &&
      !TERMINAL_STAGE_KEYS.includes(action.stage.key),
    createdAt: action.createdAt.toISOString(),
    updatedAt: action.updatedAt.toISOString(),
  };
}

function buildWhere(filters: LegalActionFilters): Prisma.LegalActionWhereInput {
  const where: Prisma.LegalActionWhereInput = {};
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.responsibleId) where.responsibleId = filters.responsibleId;
  if (filters.stageId) where.stageId = filters.stageId;
  if (filters.actionType)
    where.actionType = { contains: filters.actionType, mode: "insensitive" };
  if (filters.priority) where.priority = filters.priority;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.dueFrom || filters.dueTo) {
    where.dueDate = dateOnlyRange(filters.dueFrom, filters.dueTo);
  }
  if (filters.overdue) {
    // Mesma regra do `isLate`: dia civil do prazo antes de hoje em SP.
    where.dueDate = { lt: startOfDateOnlyDay(saoPauloDateKey()) };
    where.stage = { key: { notIn: TERMINAL_STAGE_KEYS } };
  }
  if (filters.q) {
    const processNumber = filters.q.replace(/\D/g, "");
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { actionType: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
      { client: { company: { contains: filters.q, mode: "insensitive" } } },
      ...(processNumber
        ? [{ process: { processNumber: { contains: processNumber } } }]
        : []),
    ];
  }
  return where;
}

export async function listLegalActions(
  filters: LegalActionFilters,
  scopeWhere?: Prisma.LegalActionWhereInput,
): Promise<LegalActionListResult> {
  const where = { ...buildWhere(filters), ...scopeWhere };
  const pageSize = filters.view === "kanban" ? KANBAN_LIMIT : PAGE_SIZE;
  const [total, actions, stages] = await Promise.all([
    prisma.legalAction.count({ where }),
    prisma.legalAction.findMany({
      where,
      include: actionInclude,
      orderBy: [{ stage: { sortOrder: "asc" } }, { dueDate: "asc" }],
      skip: filters.view === "list" ? (filters.page - 1) * pageSize : 0,
      take: pageSize,
    }),
    prisma.legalActionStage.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  return {
    actions: actions.map(toDTO),
    stages: stages.map(stageDTO),
    total,
    page: filters.page,
    pageSize,
  };
}

async function assertRelations(
  db: DbClient,
  clientId: number,
  processId?: number | null,
  stageId?: number | null,
) {
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true },
  });
  if (!client) throw new LegalActionError("Cliente não encontrado", 404);
  if (processId) {
    const process = await db.process.findFirst({
      where: { id: processId, clientId },
      select: { id: true },
    });
    if (!process)
      throw new LegalActionError(
        "O processo selecionado não pertence ao cliente informado",
      );
  }
  if (stageId) {
    const stage = await db.legalActionStage.findFirst({
      where: { id: stageId, active: true },
      select: { id: true },
    });
    if (!stage) throw new LegalActionError("Etapa inválida", 400);
  }
}

/* `db` opcional nas funções abaixo: com o `prisma` padrão o comportamento é
 * exatamente o de antes (transação própria); com um TransactionClient, tudo
 * roda dentro da transação do chamador — preparação para os efeitos do
 * workflow (Rodadas 2B/4) criarem/editarem tarefas atomicamente. */

/*
 * Tarefa do workflow (workflowInstanceId preenchido): as operações genéricas
 * (Kanban, edição, exclusão) continuam valendo para o trabalho do dia a dia —
 * etapas não terminais, notas, prazo, responsável (delegação), marcar item
 * do checklist — mas NÃO podem concluir/cancelar a tarefa, mudar cliente ou
 * processo (vêm do caso), apagá-la ou relaxar o checklist obrigatório. Isso
 * é do caso (src/lib/casos). Ação avulsa (workflowInstanceId nulo) segue
 * exatamente como antes.
 */
const workflowTaskManaged = (actionId: number, what: string) =>
  new CaseError(
    "WORKFLOW_TASK_MANAGED",
    `A ação #${actionId} é tarefa de um caso do workflow: ${what}.`,
    { actionId },
  );

const isWorkflowTask = (action: { workflowInstanceId?: number | null }) =>
  action.workflowInstanceId != null;

/** Item obrigatório (ativo) de tarefa do workflow não pode ser removido nem
 * virar opcional — contornaria a trava de conclusão. Itens opcionais e itens
 * novos continuam livres. */
export function requiredChecklistGuard(actionId: number): ChecklistPlanGuard {
  return (plan, existing) => {
    const required = new Set(
      existing
        .filter((item) => item.removedAt === null && item.required)
        .map((item) => item.id),
    );
    const removed = plan.removeIds.filter((id) => required.has(id));
    const relaxed = plan.updates
      .filter((u) => required.has(u.id) && u.data.required === false)
      .map((u) => u.id);
    if (removed.length > 0 || relaxed.length > 0) {
      throw workflowTaskManaged(
        actionId,
        "item obrigatório do checklist não pode ser removido nem virar opcional",
      );
    }
  };
}

/** Só para a camada de casos (CREATE_TASK) — nunca vem do payload HTTP: o
 * schema público de criação não tem workflowInstanceId. */
export interface LegalActionInternalOptions {
  workflowInstanceId?: number | null;
  /** Etapa inicial por key (padrão: NOVA). */
  stageKey?: string;
}

export async function getLegalAction(
  id: number,
  db: DbClient = prisma,
): Promise<LegalActionDTO | null> {
  const action = await db.legalAction.findUnique({
    where: { id },
    include: {
      ...actionInclude,
      stageHistory: {
        orderBy: { createdAt: "desc" },
        include: {
          fromStage: { select: { name: true } },
          toStage: { select: { name: true } },
          changedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!action) return null;
  return {
    ...toDTO(action),
    history: action.stageHistory.map((item) => ({
      id: item.id,
      fromStage: item.fromStage?.name ?? null,
      toStage: item.toStage.name,
      changedBy: item.changedBy?.name ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

/** `actorId` nulo = criação pelo SISTEMA (ex.: tarefa do workflow nascida de
 * um sinal sem usuário). */
export async function createLegalAction(
  input: LegalActionCreateInput,
  actorId: number | null,
  db: DbClient = prisma,
  internal: LegalActionInternalOptions = {},
): Promise<LegalActionDTO> {
  let stageId = input.stageId;
  if (!stageId) {
    stageId = (
      await db.legalActionStage.findFirst({
        where: { key: internal.stageKey ?? "NOVA" },
      })
    )?.id;
  }
  if (!stageId)
    throw new LegalActionError("A etapa inicial do Kanban não foi configurada");
  await assertRelations(db, input.clientId, input.processId, stageId);

  // Mesmas regras do checklist incremental (completedAt/completedById de
  // itens que já nascem concluídos) — sem nada existente, o plano só cria.
  const { creates: checklist } = planChecklistSync(
    [],
    input.checklist,
    [],
    actorId,
  );

  const id = await runInTransaction(db, async (tx) => {
    const action = await tx.legalAction.create({
      data: {
        title: input.title,
        actionType: input.actionType,
        clientId: input.clientId,
        processId: input.processId ?? null,
        responsibleId: input.responsibleId ?? null,
        stageId,
        priority: input.priority,
        contractSignedAt: input.contractSignedAt
          ? parseBrazilDate(input.contractSignedAt)
          : null,
        dueDate: input.dueDate ? parseBrazilDate(input.dueDate) : null,
        description: input.description ?? null,
        notes: input.notes ?? null,
        workflowInstanceId: internal.workflowInstanceId ?? null,
        createdById: actorId,
        checklist: { create: checklist },
        documents: { connect: input.documentIds.map((id) => ({ id })) },
      },
    });
    await tx.legalActionStageHistory.create({
      data: { actionId: action.id, toStageId: stageId!, changedById: actorId },
    });
    await recordAudit(
      {
        actorId,
        action: "CREATE",
        entityType: "LegalAction",
        entityId: action.id,
        changes: {
          clientId: input.clientId,
          processId: input.processId ?? null,
          stageId,
        },
      },
      tx,
    );
    return action.id;
  });
  const result = await getLegalAction(id, db);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function updateLegalAction(
  id: number,
  input: LegalActionUpdateInput,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionDTO> {
  const existing = await db.legalAction.findUnique({ where: { id } });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  const workflowTask = isWorkflowTask(existing);
  if (workflowTask) {
    if (input.clientId !== undefined && input.clientId !== existing.clientId) {
      throw workflowTaskManaged(id, "o cliente vem do caso");
    }
    if (
      input.processId !== undefined &&
      (input.processId ?? null) !== existing.processId
    ) {
      throw workflowTaskManaged(id, "o processo vem do caso");
    }
  }
  const clientId = input.clientId ?? existing.clientId;
  const processId =
    input.processId === undefined ? existing.processId : input.processId;
  await assertRelations(db, clientId, processId);

  await runInTransaction(db, async (tx) => {
    const data: Prisma.LegalActionUpdateInput = {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.actionType !== undefined && { actionType: input.actionType }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...(input.description !== undefined && {
        description: input.description ?? null,
      }),
      ...(input.notes !== undefined && { notes: input.notes ?? null }),
      ...(input.contractSignedAt !== undefined && {
        contractSignedAt: input.contractSignedAt
          ? parseBrazilDate(input.contractSignedAt)
          : null,
      }),
      ...(input.dueDate !== undefined && {
        dueDate: input.dueDate ? parseBrazilDate(input.dueDate) : null,
      }),
      ...(input.clientId !== undefined && {
        client: { connect: { id: input.clientId } },
      }),
      ...(input.processId !== undefined && {
        process: input.processId
          ? { connect: { id: input.processId } }
          : { disconnect: true },
      }),
      ...(input.responsibleId !== undefined && {
        responsible: input.responsibleId
          ? { connect: { id: input.responsibleId } }
          : { disconnect: true },
      }),
      ...(input.documentIds !== undefined && {
        documents: {
          set: input.documentIds.map((documentId) => ({ id: documentId })),
        },
      }),
    };
    await tx.legalAction.update({ where: { id }, data });
    // Incremental (checklist-sync.ts): preserva ids e só remove — de forma
    // lógica, sem DELETE — o que vier em `checklistRemovedIds`.
    if (
      input.checklist !== undefined ||
      input.checklistRemovedIds !== undefined
    ) {
      await syncLegalActionChecklist(
        tx,
        id,
        input.checklist ?? [],
        input.checklistRemovedIds ?? [],
        actorId,
        new Date(),
        workflowTask ? requiredChecklistGuard(id) : undefined,
      );
    }
    await recordAudit(
      {
        actorId,
        action: "UPDATE",
        entityType: "LegalAction",
        entityId: id,
        changes: input as Prisma.InputJsonValue,
      },
      tx,
    );
  });
  const result = await getLegalAction(id, db);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function moveLegalAction(
  id: number,
  stageId: number,
  actorId: number,
  db: DbClient = prisma,
): Promise<LegalActionDTO> {
  const existing = await db.legalAction.findUnique({ where: { id } });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  await assertRelations(db, existing.clientId, existing.processId, stageId);
  if (isWorkflowTask(existing) && existing.stageId !== stageId) {
    // Entre etapas não terminais pode; entrar ou sair de CONCLUIDA/CANCELADA,
    // só pelo caso (conclusão da tarefa / COMPLETE_TASK).
    const stages = await db.legalActionStage.findMany({
      where: { id: { in: [existing.stageId, stageId] } },
      select: { key: true },
    });
    if (stages.some((stage) => TERMINAL_STAGE_KEYS.includes(stage.key))) {
      throw workflowTaskManaged(
        id,
        "conclusão e cancelamento são feitos pelo caso",
      );
    }
  }
  if (existing.stageId !== stageId) {
    await runInTransaction(db, async (tx) => {
      await tx.legalAction.update({ where: { id }, data: { stageId } });
      await tx.legalActionStageHistory.create({
        data: {
          actionId: id,
          fromStageId: existing.stageId,
          toStageId: stageId,
          changedById: actorId,
        },
      });
      await recordAudit(
        {
          actorId,
          action: "MOVE_STAGE",
          entityType: "LegalAction",
          entityId: id,
          changes: { fromStageId: existing.stageId, toStageId: stageId },
        },
        tx,
      );
    });
  }
  const result = await getLegalAction(id, db);
  if (!result) throw new LegalActionError("Ação não encontrada", 404);
  return result;
}

export async function deleteLegalAction(
  id: number,
  actorId: number,
  db: DbClient = prisma,
) {
  const existing = await db.legalAction.findUnique({ where: { id } });
  if (!existing) throw new LegalActionError("Ação não encontrada", 404);
  if (isWorkflowTask(existing)) {
    throw workflowTaskManaged(
      id,
      "não pode ser excluída (é histórico do caso)",
    );
  }
  await runInTransaction(db, async (tx) => {
    await recordAudit(
      {
        actorId,
        action: "DELETE",
        entityType: "LegalAction",
        entityId: id,
        changes: { clientId: existing.clientId, stageId: existing.stageId },
      },
      tx,
    );
    await tx.legalAction.delete({ where: { id } });
  });
}

export async function listLegalActionStages(): Promise<LegalActionStageDTO[]> {
  return (
    await prisma.legalActionStage.findMany({ orderBy: { sortOrder: "asc" } })
  ).map(stageDTO);
}

export async function createLegalActionStage(
  input: LegalActionStageCreateInput,
  actorId: number,
) {
  const stage = await prisma.legalActionStage.create({ data: input });
  await recordAudit({
    actorId,
    action: "CREATE",
    entityType: "LegalActionStage",
    entityId: stage.id,
    changes: input,
  });
  return stageDTO(stage);
}

export async function updateLegalActionStage(
  id: number,
  input: LegalActionStageUpdateInput,
  actorId: number,
) {
  const stage = await prisma.legalActionStage.update({
    where: { id },
    data: input,
  });
  await recordAudit({
    actorId,
    action: "UPDATE",
    entityType: "LegalActionStage",
    entityId: id,
    changes: input,
  });
  return stageDTO(stage);
}
