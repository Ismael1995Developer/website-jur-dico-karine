/**
 * Repositório do módulo de Processos — PostgreSQL (Prisma).
 * CRUD de processos (paginado + stats) e dos sub-recursos prazos (Deadline) e
 * audiências (Hearing). O status do prazo é derivado em `computeDeadlineStatus`.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import type {
  Deadline,
  Hearing,
  Prisma,
  PrismaClient,
  Process,
} from "@prisma/client";
import { computeDeadlineStatus } from "./deadline-status";
import type {
  DeadlineDTO,
  HearingDTO,
  ProcessDetailDTO,
  ProcessDTO,
  ProcessListFilters,
  ProcessListResult,
} from "./types";
import type {
  DeadlineCreateInput,
  DeadlineUpdateInput,
  HearingCreateInput,
  HearingUpdateInput,
  ProcessCreateInput,
  ProcessUpdateInput,
} from "./validation";

const PAGE_SIZE = 20;

type ProcessDb = PrismaClient | Prisma.TransactionClient;

/** Erro de recurso inexistente — `handleApiError` o mapeia para HTTP 404. */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Recurso não encontrado") {
    super(message);
  }
}

/** Vínculo existente impede a exclusão — mesmo espírito de `ClientConflictError`. */
export class ProcessConflictError extends Error {
  status = 409;
}

export interface AdversePartyRef {
  id: number;
  name: string;
  type: string;
  document: string | null;
}

type ProcessWithRels = Process & {
  client?: { name: string } | null;
  responsibleLawyer?: { name: string } | null;
  adverseParties?: AdversePartyRef[];
};

const adversePartySelect = {
  select: { id: true, name: true, type: true, document: true },
} as const;
type HearingWithRel = Hearing & { responsible?: { name: string } | null };
type DeadlineWithRel = Deadline & { responsible?: { name: string } | null };

function toProcessDTO(p: ProcessWithRels): ProcessDTO {
  const {
    client,
    responsibleLawyer,
    adverseParties,
    createdAt,
    updatedAt,
    ...rest
  } = p;
  return {
    ...rest,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    clientName: client?.name ?? null,
    responsibleLawyerName: responsibleLawyer?.name ?? null,
    adverseParties: adverseParties ?? [],
  };
}

function toDeadlineDTO(d: DeadlineWithRel, now = new Date()): DeadlineDTO {
  const { dueDate, completedAt, createdAt, updatedAt, responsible, ...rest } =
    d;
  return {
    ...rest,
    dueDate: dueDate.toISOString(),
    completedAt: completedAt ? completedAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    status: computeDeadlineStatus(dueDate, completedAt, now),
    responsibleName: responsible?.name ?? null,
  };
}

function toHearingDTO(h: HearingWithRel): HearingDTO {
  const { date, createdAt, updatedAt, responsible, ...rest } = h;
  return {
    ...rest,
    date: date.toISOString(),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    responsibleName: responsible?.name ?? null,
  };
}

async function ensureProcess(processId: number): Promise<void> {
  const exists = await prisma.process.findUnique({
    where: { id: processId },
    select: { id: true },
  });
  if (!exists) throw new NotFoundError("Processo não encontrado");
}

/* ------------------------------ Processo ----------------------------- */

export async function listProcesses(
  filters: ProcessListFilters,
): Promise<ProcessListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.ProcessWhereInput = {};
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || q } },
      { opposingParty: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, rows, statsTotal, emAndamento, arquivado, finalizado] =
    await Promise.all([
      prisma.process.count({ where }),
      prisma.process.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          processNumber: true,
          clientId: true,
          area: true,
          status: true,
          priority: true,
          createdAt: true,
          client: { select: { name: true } },
          responsibleLawyer: { select: { name: true } },
        },
      }),
      prisma.process.count(),
      prisma.process.count({ where: { status: "em_andamento" } }),
      prisma.process.count({ where: { status: "arquivado" } }),
      prisma.process.count({ where: { status: "finalizado" } }),
    ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: { total: statsTotal, emAndamento, arquivado, finalizado },
    processes: rows.map((r) => ({
      id: r.id,
      processNumber: r.processNumber,
      clientId: r.clientId,
      clientName: r.client?.name ?? null,
      area: r.area,
      status: r.status,
      priority: r.priority,
      responsibleLawyerName: r.responsibleLawyer?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getProcessDetail(
  id: number,
): Promise<ProcessDetailDTO | null> {
  const p = await prisma.process.findUnique({
    where: { id },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      deadlines: {
        orderBy: { dueDate: "asc" },
        include: { responsible: { select: { name: true } } },
      },
      hearings: {
        orderBy: { date: "desc" },
        include: { responsible: { select: { name: true } } },
      },
    },
  });
  if (!p) return null;

  const now = new Date();
  const { deadlines, hearings, ...processOnly } = p;
  return {
    ...toProcessDTO(processOnly),
    deadlines: deadlines.map((d) => toDeadlineDTO(d, now)),
    hearings: hearings.map(toHearingDTO),
  };
}

export async function createProcess(
  input: ProcessCreateInput,
  userId?: number,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  const { adversePartyIds, ...data } = input;
  const p = await db.process.create({
    data: {
      ...data,
      createdById: userId ?? null,
      ...(adversePartyIds && adversePartyIds.length
        ? { adverseParties: { connect: adversePartyIds.map((id) => ({ id })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
    },
  });
  return toProcessDTO(p);
}

export async function updateProcess(
  id: number,
  input: ProcessUpdateInput | Prisma.ProcessUncheckedUpdateInput,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  const { adversePartyIds, ...data } = input as ProcessUpdateInput &
    Prisma.ProcessUncheckedUpdateInput;
  const p = await db.process.update({
    where: { id },
    data: {
      ...data,
      ...(adversePartyIds !== undefined
        ? {
            adverseParties: {
              set: (adversePartyIds as number[]).map((pid) => ({ id: pid })),
            },
          }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
    },
  });
  return toProcessDTO(p);
}

/** Exclusão bloqueada se houver qualquer vínculo — mesmo padrão de `deleteClient`.
 * Antes desta função o `deleteProcess` não tinha essa guarda (confiava só no
 * `onDelete` do banco); a rota manual de exclusão nunca chamou esse caminho
 * sem confirmação, mas a reversão de importação em massa precisa da checagem
 * explícita para nunca apagar um processo que já ganhou vínculos. */
export async function countProcessDependents(id: number): Promise<number> {
  const process = await prisma.process.findUnique({
    where: { id },
    select: {
      _count: {
        select: {
          deadlines: true,
          hearings: true,
          financialEntries: true,
          generatedDocuments: true,
          attendances: true,
          agendaEvents: true,
          agreements: true,
          legalActions: true,
        },
      },
    },
  });
  if (!process) return 0;
  return Object.values(process._count).reduce(
    (total, count) => total + count,
    0,
  );
}

export async function deleteProcess(
  id: number,
  actorId?: number,
): Promise<void> {
  const process = await prisma.process.findUnique({
    where: { id },
    select: { processNumber: true },
  });
  if (!process) throw new NotFoundError("Processo não encontrado");

  const linked = await countProcessDependents(id);
  if (linked > 0) {
    throw new ProcessConflictError(
      "O processo possui vínculos (prazos, audiências, financeiro, documentos, acordos, etc.). Não é possível excluir.",
    );
  }

  await prisma.$transaction(async (tx) => {
    if (actorId) {
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "Process",
          entityId: id,
          changes: { processNumber: process.processNumber },
        },
        tx,
      );
    }
    await tx.process.delete({ where: { id } });
  });
}

/* ------------------------------- Prazos ------------------------------ */

export async function addDeadline(
  processId: number,
  input: DeadlineCreateInput,
): Promise<DeadlineDTO> {
  await ensureProcess(processId);
  const d = await prisma.deadline.create({
    data: {
      processId,
      title: input.title,
      description: input.description ?? null,
      dueDate: new Date(input.dueDate),
      priority: input.priority,
      responsibleId: input.responsibleId ?? null,
    },
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

export async function updateDeadline(
  processId: number,
  deadlineId: number,
  input: DeadlineUpdateInput,
  userId?: number,
): Promise<DeadlineDTO> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");

  const data: Prisma.DeadlineUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined)
    data.description = input.description ?? null;
  if (input.dueDate !== undefined) data.dueDate = new Date(input.dueDate);
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.completed !== undefined) {
    data.completedAt = input.completed ? new Date() : null;
    data.completedById = input.completed ? (userId ?? null) : null;
  }

  const d = await prisma.deadline.update({
    where: { id: deadlineId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toDeadlineDTO(d);
}

export async function deleteDeadline(
  processId: number,
  deadlineId: number,
): Promise<void> {
  const existing = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Prazo não encontrado");
  await prisma.deadline.delete({ where: { id: deadlineId } });
}

/* ----------------------------- Audiências ---------------------------- */

export async function addHearing(
  processId: number,
  input: HearingCreateInput,
): Promise<HearingDTO> {
  await ensureProcess(processId);
  const h = await prisma.hearing.create({
    data: {
      processId,
      date: new Date(input.date),
      type: input.type,
      location: input.location ?? null,
      court: input.court ?? null,
      status: input.status ?? undefined,
      result: input.result ?? null,
      notes: input.notes ?? null,
      responsibleId: input.responsibleId ?? null,
      priority: input.priority,
    },
    include: { responsible: { select: { name: true } } },
  });
  return toHearingDTO(h);
}

export async function updateHearing(
  processId: number,
  hearingId: number,
  input: HearingUpdateInput,
): Promise<HearingDTO> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");

  const data: Prisma.HearingUncheckedUpdateInput = {};
  if (input.date !== undefined) data.date = new Date(input.date);
  if (input.type !== undefined) data.type = input.type;
  if (input.location !== undefined) data.location = input.location ?? null;
  if (input.court !== undefined) data.court = input.court ?? null;
  if (input.status !== undefined) data.status = input.status;
  if (input.result !== undefined) data.result = input.result ?? null;
  if (input.notes !== undefined) data.notes = input.notes ?? null;
  if (input.responsibleId !== undefined)
    data.responsibleId = input.responsibleId ?? null;
  if (input.priority !== undefined) data.priority = input.priority;

  const h = await prisma.hearing.update({
    where: { id: hearingId },
    data,
    include: { responsible: { select: { name: true } } },
  });
  return toHearingDTO(h);
}

export async function deleteHearing(
  processId: number,
  hearingId: number,
): Promise<void> {
  const existing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Audiência não encontrada");
  await prisma.hearing.delete({ where: { id: hearingId } });
}
