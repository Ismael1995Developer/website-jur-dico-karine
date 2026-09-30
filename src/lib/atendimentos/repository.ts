/**
 * Repositório de atendimentos (Attendance) — PostgreSQL/Prisma. O atendimento
 * amarra a consulta: cliente, área, respostas do checklist e vínculos
 * (processo/honorários) já criados pelos respectivos módulos.
 *
 * Fase 1.2 — `tenantId` explícito (ver client-repository.ts para o mesmo
 * padrão): `string` nas rotas migradas (src/app/api/painel/atendimentos/**).
 * `createAttendance` ainda aceita `string | null` por compatibilidade de
 * assinatura, mas nenhum chamador passa `null` desde que o wizard passou a
 * receber o tenant da rota (Workflow Rodada 1).
 */

import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";
import type { Attendance, Prisma, PrismaClient } from "@prisma/client";
import type {
  AttendanceAnswers,
  AttendanceDTO,
  AttendanceListFilters,
  AttendanceListResult,
} from "./types";
import type { AttendanceCreateInput } from "./validation";

const PAGE_SIZE = 20;

const relInclude = {
  client: { select: { name: true } },
  process: { select: { processNumber: true } },
} satisfies Prisma.AttendanceInclude;

type AttendanceWithRels = Attendance & {
  client?: { name: string } | null;
  process?: { processNumber: string | null } | null;
};

function toAttendanceDTO(a: AttendanceWithRels): AttendanceDTO {
  return {
    id: a.id,
    clientId: a.clientId,
    clientName: a.client?.name ?? null,
    area: a.area,
    status: a.status,
    summary: a.summary,
    answers: (a.answers as AttendanceAnswers | null) ?? null,
    estimatedValue: a.estimatedValue,
    notes: a.notes,
    processId: a.processId,
    processNumber: a.process?.processNumber ?? null,
    responsibleLawyerId: a.responsibleLawyerId,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function listAttendances(
  filters: AttendanceListFilters,
  tenantId: string,
  scopeWhere?: Prisma.AttendanceWhereInput,
): Promise<AttendanceListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.AttendanceWhereInput = { tenantId, ...scopeWhere };
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.area) where.area = filters.area;
  if (filters.from || filters.to) {
    where.createdAt = saoPauloDateRange(filters.from, filters.to);
  }

  const [total, rows] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: relInclude,
    }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    attendances: rows.map(toAttendanceDTO),
  };
}

/** `db` opcional: a abertura de caso (src/lib/casos) lê o atendimento DENTRO
 * da própria transação. */
export async function getAttendance(
  id: number,
  tenantId: string,
  db: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<AttendanceDTO | null> {
  const a = await db.attendance.findFirst({
    where: { id, tenantId },
    include: relInclude,
  });
  return a ? toAttendanceDTO(a) : null;
}

/**
 * `db` opcional (BUG-013) — permite compor esta criação dentro da mesma
 * transação do orquestrador de atendimento (wizard.ts).
 *
 * Fase 1.2O: quando `tenantId` é informado, valida que `clientId`/`processId`
 * pertencem ao MESMO tenant antes de criar — nunca confia que uma FK válida
 * (o cliente/processo existe) implica mesmo tenant (docs/legispro/
 * MULTITENANCY_SECURITY.md, "FK não é suficiente").
 */
export async function createAttendance(
  input: AttendanceCreateInput,
  tenantId: string | null,
  userId?: number,
  db: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<AttendanceDTO> {
  if (tenantId) {
    const client = await db.client.findFirst({
      where: { id: input.clientId, tenantId },
      select: { id: true },
    });
    if (!client) {
      throw new AttendanceCrossTenantError("Cliente não encontrado.");
    }
    if (input.processId) {
      const process = await db.process.findFirst({
        where: { id: input.processId, tenantId },
        select: { id: true },
      });
      if (!process) {
        throw new AttendanceCrossTenantError("Processo não encontrado.");
      }
    }
  }

  const a = await db.attendance.create({
    data: {
      clientId: input.clientId,
      area: input.area,
      summary: input.summary ?? null,
      answers: (input.answers ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
      estimatedValue: input.estimatedValue ?? null,
      notes: input.notes ?? null,
      processId: input.processId ?? null,
      tenantId,
      createdById: userId ?? null,
    },
    include: relInclude,
  });
  return toAttendanceDTO(a);
}

export class AttendanceCrossTenantError extends Error {
  status = 404;
}

/** Atendimento que originou caso(s) jurídico(s) — `handleApiError` → 409. */
export class AttendanceConflictError extends Error {
  status = 409;
}

/**
 * BUG-015: exclusão era um `delete` puro, sem nenhuma trilha — dado jurídico
 * apagado sem registrar quem/quando/o quê. Snapshot mínimo (nunca as
 * respostas do checklist, que podem conter dado sensível) + delete na
 * mesma transação, para nunca existir um "apagou mas não conseguiu
 * auditar" nem um "audit de algo que não foi apagado de verdade".
 *
 * Workflow jurídico: atendimento que abriu caso (WorkflowInstance) NUNCA é
 * apagado fisicamente — o caso guarda a origem. Checagem dentro da mesma
 * transação do delete; o FK RESTRICT de WorkflowInstance.attendanceId é a
 * última barreira contra corrida. Atendimento sem caso segue como antes.
 */
export async function deleteAttendance(
  id: number,
  tenantId: string,
  actorId?: number,
): Promise<void> {
  const existing = await prisma.attendance.findFirst({
    where: { id, tenantId },
    select: { clientId: true, area: true, processId: true },
  });
  if (!existing) return;

  await prisma.$transaction(async (tx) => {
    const cases = await tx.workflowInstance.count({
      where: { attendanceId: id },
    });
    if (cases > 0) {
      throw new AttendanceConflictError(
        "Este atendimento originou caso(s) jurídico(s) e não pode ser excluído.",
      );
    }
    if (actorId) {
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "Attendance",
          entityId: id,
          changes: existing,
        },
        tx,
      );
    }
    await tx.attendance.delete({ where: { id } });
  });
}
