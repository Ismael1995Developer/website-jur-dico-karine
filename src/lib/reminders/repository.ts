/**
 * Repositório do módulo genérico de lembretes (EntityReminder) — CRUD +
 * consultas usadas pelo sino/central e pelo popup consolidado.
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { isReminderOverdue, needsShowingToday } from "./logic";
import type { CreateReminderInput, SnoozeReminderInput } from "./validation";
import type {
  EntityReminderDTO,
  ReminderCounts,
  ReminderFilters,
  ReminderTargetType,
} from "./types";

type ReminderDb = PrismaClient | Prisma.TransactionClient;

export class ReminderError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const reminderInclude = {
  assignedUser: { select: { name: true } },
  resolvedBy: { select: { name: true } },
} satisfies Prisma.EntityReminderInclude;

type ReminderWithRelations = Prisma.EntityReminderGetPayload<{
  include: typeof reminderInclude;
}>;

function toDTO(
  row: ReminderWithRelations,
  now = new Date(),
): EntityReminderDTO {
  const status = row.status as EntityReminderDTO["status"];
  return {
    id: row.id,
    targetType: row.targetType as ReminderTargetType,
    targetId: row.targetId,
    title: row.title,
    description: row.description,
    assignedUserId: row.assignedUserId,
    assignedUserName: row.assignedUser?.name ?? null,
    dueAt: row.dueAt.toISOString(),
    status,
    snoozedUntil: row.snoozedUntil?.toISOString() ?? null,
    lastShownAt: row.lastShownAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    resolvedByName: row.resolvedBy?.name ?? null,
    isOverdue: isReminderOverdue(status, row.dueAt, row.snoozedUntil, now),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Cria um lembrete. Não deduplica por (targetType, targetId) — várias
 * entidades legitimamente têm mais de um lembrete simultâneo (ex.: audiência
 * com aviso de 15 dias + 2 dias antes). Idempotência de lembretes AUTOMÁTICOS
 * (ex.: o do contrato assinado) é responsabilidade de quem chama, checando
 * `hasActiveReminderForTarget` antes — ver src/lib/contracts/repository.ts.
 *
 * `options.tenantId` (opcional): escritório do lembrete, gravado em
 * EntityReminder.tenantId e no AuditLog — vem do servidor, nunca do payload
 * HTTP. Sem ele, nulo como sempre foi. */
export async function createReminder(
  input: CreateReminderInput,
  actorId: number | null,
  db: ReminderDb = prisma,
  options: { tenantId?: string | null } = {},
): Promise<EntityReminderDTO> {
  const tenantId = options.tenantId ?? null;
  const row = await db.entityReminder.create({
    data: {
      targetType: input.targetType,
      targetId: input.targetId,
      title: input.title,
      description: input.description ?? null,
      assignedUserId: input.assignedUserId ?? null,
      dueAt: new Date(input.dueAt),
      createdById: actorId,
      ...(tenantId && { tenantId }),
    },
    include: reminderInclude,
  });
  await recordAudit(
    {
      actorId,
      action: "REMINDER_CREATED",
      entityType: "EntityReminder",
      entityId: row.id,
      changes: { targetType: input.targetType, targetId: input.targetId },
      ...(tenantId && { tenantId }),
    },
    db,
  );
  return toDTO(row);
}

function buildWhere(
  filters: ReminderFilters,
  now: Date,
): Prisma.EntityReminderWhereInput {
  const where: Prisma.EntityReminderWhereInput = {};
  if (Array.isArray(filters.assignedUserId)) {
    where.assignedUserId = { in: filters.assignedUserId };
  } else if (filters.assignedUserId) {
    where.assignedUserId = filters.assignedUserId;
  }
  if (filters.targetType) where.targetType = filters.targetType;
  if (filters.targetId) where.targetId = filters.targetId;
  if (filters.overdue) {
    where.status = { in: ["PENDING", "SNOOZED"] };
    where.OR = [
      { status: "PENDING", dueAt: { lte: now } },
      { status: "SNOOZED", snoozedUntil: { lte: now } },
    ];
  } else if (filters.active) {
    where.status = { in: ["PENDING", "SNOOZED"] };
  } else if (filters.status) {
    where.status = filters.status;
  }
  return where;
}

const LIST_LIMIT = 200;

export async function listReminders(
  filters: ReminderFilters,
): Promise<EntityReminderDTO[]> {
  const now = new Date();
  const rows = await prisma.entityReminder.findMany({
    where: buildWhere(filters, now),
    include: reminderInclude,
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    take: LIST_LIMIT,
  });
  return rows.map((row) => toDTO(row, now));
}

/** Vencidos e ainda não resolvidos de um usuário — usado pelo sino/central.
 * Escopo pequeno de propósito (performance): usa o índice
 * [assignedUserId, status, dueAt]. */
export async function getOverdueReminders(
  assignedUserId: number,
): Promise<EntityReminderDTO[]> {
  return listReminders({ assignedUserId, overdue: true });
}

/** Todos os ativos (pendentes + adiados) de um usuário, vencidos ou não —
 * usado pela central do sino (Épico 19: seções Atrasados/Próximos). */
export async function getActiveReminders(
  assignedUserId: number,
): Promise<EntityReminderDTO[]> {
  return listReminders({ assignedUserId, active: true });
}

/** Só os que precisam ABRIR o popup automaticamente agora (vencidos + ainda
 * não mostrados hoje) — distinto de "todos os vencidos" (isso é
 * `getOverdueReminders`, sempre visível na central/sino). */
export async function getRemindersNeedingPopup(
  assignedUserId: number,
): Promise<EntityReminderDTO[]> {
  const now = new Date();
  const rows = await prisma.entityReminder.findMany({
    where: { assignedUserId, status: { in: ["PENDING", "SNOOZED"] } },
    include: reminderInclude,
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
  });
  return rows
    .filter((row) =>
      needsShowingToday(
        row.status as EntityReminderDTO["status"],
        row.dueAt,
        row.snoozedUntil,
        row.lastShownAt,
        now,
      ),
    )
    .map((row) => toDTO(row, now));
}

const RESOLVED_LIMIT = 50;

/** Últimos resolvidos de um usuário — aba "Concluídos" da central (Épico 19). */
export async function getResolvedReminders(
  assignedUserId: number,
): Promise<EntityReminderDTO[]> {
  const rows = await prisma.entityReminder.findMany({
    where: { assignedUserId, status: "RESOLVED" },
    include: reminderInclude,
    orderBy: { resolvedAt: "desc" },
    take: RESOLVED_LIMIT,
  });
  return rows.map((row) => toDTO(row));
}

export async function countReminders(
  assignedUserId: number,
): Promise<ReminderCounts> {
  const now = new Date();
  const [overdue, active] = await Promise.all([
    prisma.entityReminder.count({
      where: {
        assignedUserId,
        OR: [
          { status: "PENDING", dueAt: { lte: now } },
          { status: "SNOOZED", snoozedUntil: { lte: now } },
        ],
      },
    }),
    prisma.entityReminder.count({
      where: { assignedUserId, status: { in: ["PENDING", "SNOOZED"] } },
    }),
  ]);
  return { overdue, upcoming: active - overdue, total: active };
}

/** Marca como "mostrado agora" — impede o popup de reabrir sozinho no mesmo
 * dia (Épico 17). Nunca resolve o lembrete: "visto" e "resolvido" são
 * conceitos diferentes (Épico 16) — o lembrete some da central só quando
 * resolvido. */
export async function markRemindersShown(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await prisma.entityReminder.updateMany({
    where: { id: { in: ids } },
    data: { lastShownAt: new Date() },
  });
}

export async function snoozeReminder(
  id: number,
  input: SnoozeReminderInput,
  actorId: number,
): Promise<EntityReminderDTO> {
  const existing = await prisma.entityReminder.findUnique({ where: { id } });
  if (!existing) throw new ReminderError("Lembrete não encontrado", 404);
  const row = await prisma.entityReminder.update({
    where: { id },
    data: { status: "SNOOZED", snoozedUntil: new Date(input.snoozedUntil) },
    include: reminderInclude,
  });
  await recordAudit({
    actorId,
    action: "REMINDER_SNOOZED",
    entityType: "EntityReminder",
    entityId: id,
    changes: { snoozedUntil: input.snoozedUntil },
  });
  return toDTO(row);
}

export async function resolveReminder(
  id: number,
  actorId: number,
): Promise<EntityReminderDTO> {
  const existing = await prisma.entityReminder.findUnique({ where: { id } });
  if (!existing) throw new ReminderError("Lembrete não encontrado", 404);
  const row = await prisma.entityReminder.update({
    where: { id },
    data: {
      status: "RESOLVED",
      resolvedAt: new Date(),
      resolvedById: actorId,
    },
    include: reminderInclude,
  });
  await recordAudit({
    actorId,
    action: "REMINDER_RESOLVED",
    entityType: "EntityReminder",
    entityId: id,
    changes: {},
  });
  return toDTO(row);
}

/** Resolve TODOS os lembretes pendentes/adiados de uma entidade — usado
 * quando o alvo é concluído por outro fluxo (ex.: Ação "Protocolar inicial"
 * concluída ao informar o CNJ do processo). Silencioso se não houver nenhum
 * (a entidade pode nunca ter tido lembrete). */
export async function resolveRemindersByTarget(
  targetType: ReminderTargetType,
  targetId: number,
  actorId: number | null,
  db: ReminderDb = prisma,
): Promise<number> {
  const result = await db.entityReminder.updateMany({
    where: { targetType, targetId, status: { in: ["PENDING", "SNOOZED"] } },
    data: { status: "RESOLVED", resolvedAt: new Date(), resolvedById: actorId },
  });
  if (result.count > 0) {
    await recordAudit(
      {
        actorId,
        action: "REMINDER_RESOLVED",
        entityType: "EntityReminder",
        entityId: `${targetType}:${targetId}`,
        changes: { targetType, targetId, count: result.count },
      },
      db,
    );
  }
  return result.count;
}

/** Já existe um lembrete ativo (pendente ou adiado) para este alvo? Usado
 * para idempotência de criação automática (ex.: signContract). */
export async function hasActiveReminderForTarget(
  targetType: ReminderTargetType,
  targetId: number,
  db: ReminderDb = prisma,
): Promise<boolean> {
  const existing = await db.entityReminder.findFirst({
    where: { targetType, targetId, status: { in: ["PENDING", "SNOOZED"] } },
    select: { id: true },
  });
  return Boolean(existing);
}
