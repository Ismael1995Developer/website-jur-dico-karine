/**
 * Repositório do módulo de Processos — PostgreSQL (Prisma).
 * CRUD de processos (paginado + stats) e dos sub-recursos prazos (Deadline) e
 * audiências (Hearing). O status do prazo é derivado em `computeDeadlineStatus`.
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import { parseBrazilDate } from "@/lib/acordos/status";
import { parseDateTimeInput } from "@/lib/datas";
import { decimalToNumberOrNull } from "@/lib/money";
import type {
  Deadline,
  Hearing,
  Prisma,
  PrismaClient,
  Process,
} from "@prisma/client";
import { isValidCnjFormat, onlyDigits } from "./cnj";
import { resolveRemindersByTarget } from "@/lib/reminders/repository";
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

/** Violação de regra de negócio na validação de processNumber/status. */
export class ProcessValidationError extends Error {
  status = 400;
}

/** CNJ é opcional só quando status = "pre_protocolo" (contrato assinado,
 * inicial ainda não protocolada) — qualquer outro status exige um CNJ válido
 * (20 dígitos). Verificado aqui, não no Zod: um PATCH parcial pode mudar só
 * um dos dois campos — só o repositório sabe a combinação efetiva (novo
 * valor ou o que já está salvo). */
function assertProcessNumberRule(
  status: string,
  processNumber: string | null | undefined,
) {
  if (status === "pre_protocolo") return;
  const digits = (processNumber ?? "").replace(/\D/g, "");
  if (digits.length === 0) {
    throw new ProcessValidationError(
      "Informe o número do processo (CNJ) — só pré-processos (aguardando protocolo) podem ficar sem número.",
    );
  }
  if (digits.length !== 20) {
    throw new ProcessValidationError("Número CNJ deve ter 20 dígitos");
  }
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
  tags?: { id: number; name: string; color: string; archived: boolean }[];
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
    tags,
    createdAt,
    updatedAt,
    claimValue,
    ...rest
  } = p;
  return {
    ...rest,
    claimValue: decimalToNumberOrNull(claimValue),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    clientName: client?.name ?? null,
    responsibleLawyerName: responsibleLawyer?.name ?? null,
    adverseParties: adverseParties ?? [],
    tags: tags ?? [],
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

async function ensureProcess(
  processId: number,
  db: ProcessDb = prisma,
): Promise<void> {
  const exists = await db.process.findUnique({
    where: { id: processId },
    select: { id: true },
  });
  if (!exists) throw new NotFoundError("Processo não encontrado");
}

/** Dono do processo (`responsibleLawyerId`) — usado pela checagem de escopo
 * (RBAC) antes de criar prazo/audiência num processo existente, sem precisar
 * carregar a ficha completa (`getProcessDetail`). */
export async function getProcessOwner(
  processId: number,
): Promise<{ responsibleLawyerId: number | null } | null> {
  return prisma.process.findUnique({
    where: { id: processId },
    select: { responsibleLawyerId: true },
  });
}

/* ------------------------------ Processo ----------------------------- */

export async function listProcesses(
  filters: ProcessListFilters,
  tenantId: string,
  scopeWhere?: Prisma.ProcessWhereInput,
): Promise<ProcessListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.ProcessWhereInput = { tenantId };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  else if (filters.excludeArchived) where.status = { not: "arquivado" };
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || q } },
      { opposingParty: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (filters.tagIds && filters.tagIds.length > 0) {
    where.tags = { some: { id: { in: filters.tagIds } } };
  }
  // Escopo (RBAC) combinado por AND — nunca deixar o OR da busca por texto
  // "engolir" o filtro de escopo (Épico 41: sempre filtrar na query).
  const scopedWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [where, scopeWhere] }
    : where;
  // Fase 1.2: base para os contadores de estatística abaixo — sempre
  // tenantId + escopo, nunca só escopo (senão viraria estatística
  // cross-tenant), independente do texto livre digitado na busca.
  const statsBaseWhere: Prisma.ProcessWhereInput = scopeWhere
    ? { AND: [{ tenantId }, scopeWhere] }
    : { tenantId };

  const [total, rows, statsTotal, emAndamento, arquivado, finalizado] =
    await Promise.all([
      prisma.process.count({ where: scopedWhere }),
      prisma.process.findMany({
        where: scopedWhere,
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
          tags: {
            select: { id: true, name: true, color: true, archived: true },
          },
        },
      }),
      prisma.process.count({ where: statsBaseWhere }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "em_andamento" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "arquivado" }] },
      }),
      prisma.process.count({
        where: { AND: [statsBaseWhere, { status: "finalizado" }] },
      }),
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
      tags: r.tags,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getProcessDetail(
  id: number,
  tenantId: string | null,
): Promise<ProcessDetailDTO | null> {
  const p = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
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
  tenantId: string | null,
  userId?: number,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  assertProcessNumberRule(input.status ?? "em_andamento", input.processNumber);
  if (tenantId) {
    // Fase 1.2O: cliente precisa pertencer ao MESMO tenant — FK sozinha só
    // garante que o cliente existe, não que é deste tenant.
    const client = await db.client.findFirst({
      where: { id: input.clientId, tenantId },
      select: { id: true },
    });
    if (!client) throw new NotFoundError("Cliente não encontrado");
  }
  const { adversePartyIds, tagIds, ...data } = input;
  const p = await db.process.create({
    data: {
      ...data,
      tenantId,
      createdById: userId ?? null,
      ...(adversePartyIds && adversePartyIds.length
        ? { adverseParties: { connect: adversePartyIds.map((id) => ({ id })) } }
        : {}),
      ...(tagIds && tagIds.length
        ? { tags: { connect: tagIds.map((id) => ({ id })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
    },
  });
  return toProcessDTO(p);
}

export async function updateProcess(
  id: number,
  tenantId: string | null,
  input: ProcessUpdateInput | Prisma.ProcessUncheckedUpdateInput,
  db: ProcessDb = prisma,
): Promise<ProcessDTO> {
  const { adversePartyIds, tagIds, ...data } = input as ProcessUpdateInput &
    Prisma.ProcessUncheckedUpdateInput;

  if (tenantId) {
    const owned = await db.process.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!owned) throw new NotFoundError("Processo não encontrado");
  }

  if (data.status !== undefined || data.processNumber !== undefined) {
    const existing = await db.process.findUnique({
      where: { id },
      select: { status: true, processNumber: true },
    });
    if (!existing) throw new NotFoundError("Processo não encontrado");
    assertProcessNumberRule(
      (data.status as string | undefined) ?? existing.status,
      data.processNumber !== undefined
        ? (data.processNumber as string | null)
        : existing.processNumber,
    );
  }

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
      ...(tagIds !== undefined
        ? { tags: { set: (tagIds as number[]).map((tid) => ({ id: tid })) } }
        : {}),
    },
    include: {
      client: { select: { name: true } },
      responsibleLawyer: { select: { name: true } },
      adverseParties: adversePartySelect,
      tags: { select: { id: true, name: true, color: true, archived: true } },
    },
  });
  return toProcessDTO(p);
}

/**
 * Transição Pré-processo → Protocolado (Épico 10): informa o CNJ, muda o
 * status e — quando o pré-processo nasceu de um contrato assinado — move a
 * Ação "Protocolar inicial" para a etapa "Protocolada" e resolve o lembrete
 * relacionado. Tudo numa transação: ou a transição inteira acontece, ou nada.
 * Processos sem contrato de origem (criados manualmente) só têm o próprio
 * status/CNJ atualizados — não há Ação/Lembrete pra tocar.
 */
export async function protocolProcess(
  id: number,
  processNumber: string,
  actorId: number,
): Promise<ProcessDetailDTO> {
  const digits = onlyDigits(processNumber);
  if (!isValidCnjFormat(digits)) {
    throw new ProcessValidationError("Número CNJ deve ter 20 dígitos");
  }

  const existing = await prisma.process.findUnique({
    where: { id },
    select: { id: true, status: true, contractId: true },
  });
  if (!existing) throw new NotFoundError("Processo não encontrado");
  if (existing.status !== "pre_protocolo") {
    throw new ProcessValidationError(
      "Este processo não está aguardando protocolo.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.process.update({
      where: { id },
      data: { processNumber: digits, status: "em_andamento" },
    });
    await recordAudit(
      {
        actorId,
        action: "PROCESS_PROTOCOL_NUMBER_ADDED",
        entityType: "Process",
        entityId: id,
        changes: { processNumber: digits },
      },
      tx,
    );
    await recordAudit(
      {
        actorId,
        action: "PROCESS_PROTOCOLLED",
        entityType: "Process",
        entityId: id,
        changes: {},
      },
      tx,
    );

    if (!existing.contractId) return;
    const legalAction = await tx.legalAction.findUnique({
      where: { contractId: existing.contractId },
      select: { id: true, stageId: true },
    });
    if (!legalAction) return;

    const stage = await tx.legalActionStage.findFirst({
      where: { key: "PROTOCOLADA" },
      select: { id: true },
    });
    if (!stage) return;

    await tx.legalAction.update({
      where: { id: legalAction.id },
      data: { stageId: stage.id },
    });
    await tx.legalActionStageHistory.create({
      data: {
        actionId: legalAction.id,
        fromStageId: legalAction.stageId,
        toStageId: stage.id,
        changedById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        action: "INITIAL_ACTION_COMPLETED",
        entityType: "LegalAction",
        entityId: legalAction.id,
        changes: { processId: id },
      },
      tx,
    );

    await resolveRemindersByTarget("LEGAL_ACTION", legalAction.id, actorId, tx);
  });

  const result = await getProcessDetail(id, null);
  if (!result) throw new NotFoundError("Processo não encontrado");
  return result;
}

/** Exclusão bloqueada se houver qualquer vínculo — mesmo padrão de `deleteClient`.
 * Antes desta função o `deleteProcess` não tinha essa guarda (confiava só no
 * `onDelete` do banco); a rota manual de exclusão nunca chamou esse caminho
 * sem confirmação, mas a reversão de importação em massa precisa da checagem
 * explícita para nunca apagar um processo que já ganhou vínculos. */
export async function countProcessDependents(
  id: number,
  tenantId: string | null,
): Promise<number> {
  const process = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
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
          // Workflow jurídico: FKs RESTRICT — contar aqui mantém o 409
          // amigável em vez de um erro de FK.
          workflowInstances: true,
          judicialEvents: true,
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
  tenantId: string | null,
  actorId?: number,
): Promise<void> {
  const process = await prisma.process.findFirst({
    where: tenantId ? { id, tenantId } : { id },
    select: { processNumber: true },
  });
  if (!process) throw new NotFoundError("Processo não encontrado");

  const linked = await countProcessDependents(id, tenantId);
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

/** `db` opcional (mesmo padrão de createProcess): permite criar o prazo
 * dentro da transação de um chamador (efeitos futuros do workflow). */
export async function addDeadline(
  processId: number,
  input: DeadlineCreateInput,
  db: ProcessDb = prisma,
): Promise<DeadlineDTO> {
  await ensureProcess(processId, db);
  const d = await db.deadline.create({
    data: {
      processId,
      title: input.title,
      description: input.description ?? null,
      // Data civil (sem hora) — ancorada ao meio-dia -03:00, não meia-noite
      // UTC, senão o prazo exibe/vence um dia antes em São Paulo (BUG-005).
      // Mesmo helper já usado pelo Financeiro/Acordos.
      dueDate: parseBrazilDate(input.dueDate),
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
  if (input.dueDate !== undefined)
    data.dueDate = parseBrazilDate(input.dueDate); // BUG-005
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

/** Dono efetivo do prazo, pra checagem de escopo antes de editar/excluir:
 * `responsibleId` do prazo quando setado (alguém específico cuida dele);
 * senão cai pro `responsibleLawyerId` do processo — a maioria dos prazos
 * não tem responsável próprio (campo opcional, pensado pra delegar a
 * alguém diferente do advogado do processo), e sem esse fallback um prazo
 * "de ninguém" fica intocável até por quem já responde pelo processo
 * inteiro (achado real ao validar a Rodada 6a: Secretaria do mesmo
 * departamento não conseguia editar prazo sem responsável). */
export async function getDeadlineOwner(
  processId: number,
  deadlineId: number,
): Promise<{ ownerId: number | null } | null> {
  const deadline = await prisma.deadline.findFirst({
    where: { id: deadlineId, processId },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!deadline) return null;
  return {
    ownerId: deadline.responsibleId ?? deadline.process.responsibleLawyerId,
  };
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

/** Data/hora da audiência → instante. O formulário envia o valor do
 * `datetime-local` ("2026-09-30T14:30", sem fuso): é hora de SÃO PAULO.
 * `new Date(...)` usava o fuso do servidor — em produção (UTC) gravava
 * 14:30Z e a tela mostrava 11:30. Texto com fuso (ISO "…Z") segue valendo. */
function hearingInstant(value: string): Date {
  const instant = parseDateTimeInput(value);
  if (!instant) {
    throw new RangeError(`Data/hora da audiência inválida: ${value}`);
  }
  return instant;
}

/** `db` opcional — mesmo motivo de `addDeadline`. */
export async function addHearing(
  processId: number,
  input: HearingCreateInput,
  db: ProcessDb = prisma,
): Promise<HearingDTO> {
  await ensureProcess(processId, db);
  const h = await db.hearing.create({
    data: {
      processId,
      date: hearingInstant(input.date),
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

/** Dono efetivo da audiência — mesmo fallback de `getDeadlineOwner` (ver
 * comentário lá): `responsibleId` da audiência quando setado, senão o
 * `responsibleLawyerId` do processo. */
export async function getHearingOwner(
  processId: number,
  hearingId: number,
): Promise<{ ownerId: number | null } | null> {
  const hearing = await prisma.hearing.findFirst({
    where: { id: hearingId, processId },
    select: {
      responsibleId: true,
      process: { select: { responsibleLawyerId: true } },
    },
  });
  if (!hearing) return null;
  return {
    ownerId: hearing.responsibleId ?? hearing.process.responsibleLawyerId,
  };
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
  if (input.date !== undefined) data.date = hearingInstant(input.date);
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
