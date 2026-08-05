/**
 * Repositório do módulo de Clientes — persistência no PostgreSQL (Prisma).
 * CRUD paginado + conversão idempotente de Agendamentos/Leads em Clientes.
 */

import { prisma } from "@/lib/prisma";
import type { Client, Prisma, PrismaClient } from "@prisma/client";
import type { ClientDTO, ClientListFilters, ClientListResult } from "./types";
import type { ClientCreateInput, ClientUpdateInput } from "./validation";
import { bookingToClientInput, leadToClientInput } from "./mappers";
import { recordAudit } from "@/lib/audit";
import { saoPauloDateRange } from "@/lib/dashboard/date";

const PAGE_SIZE = 20;

type ClientDb = PrismaClient | Prisma.TransactionClient;

/** Erro de recurso inexistente — `handleApiError` o mapeia para HTTP 404. */
export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Recurso não encontrado") {
    super(message);
  }
}

/** Serializa um Client do Prisma para o DTO da UI (datas em ISO). */
export function toClientDTO(c: Client): ClientDTO {
  return {
    ...c,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

/** Lista paginada de clientes + estatísticas globais por tipo/status. */
export async function listClients(
  filters: ClientListFilters,
): Promise<ClientListResult> {
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.ClientWhereInput = {};
  if (filters.type) where.type = filters.type;
  if (typeof filters.isActive === "boolean") where.isActive = filters.isActive;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }

  if (filters.q) {
    const q = filters.q.trim();
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      ...(digits
        ? [
            { cpf: { contains: digits } },
            { cnpj: { contains: digits } },
            { phone: { contains: digits } },
            { cellphone: { contains: digits } },
          ]
        : []),
    ];
  }

  const [total, rows, pf, pj, inactive] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.client.count({ where: { type: "PF" } }),
    prisma.client.count({ where: { type: "PJ" } }),
    prisma.client.count({ where: { isActive: false } }),
  ]);

  return {
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: { total: pf + pj, pf, pj, inactive },
    clients: rows.map(toClientDTO),
  };
}

export async function getClient(id: number): Promise<ClientDTO | null> {
  const c = await prisma.client.findUnique({ where: { id } });
  return c ? toClientDTO(c) : null;
}

export async function createClient(
  input: ClientCreateInput,
  userId?: number,
  db: ClientDb = prisma,
): Promise<ClientDTO> {
  const c = await db.client.create({
    data: { ...input, createdById: userId ?? null },
  });
  return toClientDTO(c);
}

export async function updateClient(
  id: number,
  input: ClientUpdateInput | Prisma.ClientUncheckedUpdateInput,
  db: ClientDb = prisma,
): Promise<ClientDTO> {
  const c = await db.client.update({ where: { id }, data: input });
  return toClientDTO(c);
}

export async function countClientDependents(id: number): Promise<number> {
  const client = await prisma.client.findUnique({
    where: { id },
    select: {
      _count: {
        select: {
          processes: true,
          financialEntries: true,
          agreements: true,
          legalActions: true,
          generatedDocuments: true,
          attendances: true,
        },
      },
    },
  });
  if (!client) return 0;
  return Object.values(client._count).reduce(
    (total, count) => total + count,
    0,
  );
}

export async function deleteClient(
  id: number,
  actorId?: number,
): Promise<void> {
  const client = await prisma.client.findUnique({
    where: { id },
    select: { name: true },
  });
  if (!client) throw new NotFoundError("Cliente não encontrado");
  const linked = await countClientDependents(id);
  if (linked > 0) {
    throw new ClientConflictError(
      "O cliente possui vínculos jurídicos ou financeiros. Inative o cadastro em vez de excluí-lo.",
    );
  }
  await prisma.$transaction(async (tx) => {
    if (actorId) {
      await recordAudit(
        {
          actorId,
          action: "DELETE",
          entityType: "Client",
          entityId: id,
          changes: { name: client.name },
        },
        tx,
      );
    }
    await tx.client.delete({ where: { id } });
  });
}

export class ClientConflictError extends Error {
  status = 409;
}

export interface ConversionResult {
  client: ClientDTO;
  /** false quando o cliente de origem já existia (operação idempotente). */
  created: boolean;
}

/** Cria (ou retorna) o Cliente de um Agendamento. Idempotente por bookingId. */
export async function createClientFromBooking(
  bookingId: number,
  userId?: number,
): Promise<ConversionResult> {
  const existing = await prisma.client.findUnique({
    where: { convertedFromBookingId: bookingId },
  });
  if (existing) return { client: toClientDTO(existing), created: false };

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new NotFoundError("Agendamento não encontrado");

  const c = await prisma.client.create({
    data: { ...bookingToClientInput(booking), createdById: userId ?? null },
  });
  return { client: toClientDTO(c), created: true };
}

/** Cria (ou retorna) o Cliente de um Lead do CRM. Idempotente por leadId. */
export async function createClientFromLead(
  leadId: number,
  userId?: number,
): Promise<ConversionResult> {
  const existing = await prisma.client.findFirst({
    where: { convertedFromLeadId: leadId },
  });
  if (existing) return { client: toClientDTO(existing), created: false };

  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new NotFoundError("Lead não encontrado");

  const c = await prisma.client.create({
    data: { ...leadToClientInput(lead), createdById: userId ?? null },
  });
  return { client: toClientDTO(c), created: true };
}
