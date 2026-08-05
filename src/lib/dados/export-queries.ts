/**
 * Consultas de exportação — encontram os IDs que casam com os filtros
 * (mesmo vocabulário de filtro das listagens), sem paginação, até um teto de
 * segurança. Reaproveita `getClient`/`getProcessDetail`/`getAgreement` (já
 * existentes) para montar cada linha exportada, em vez de duplicar a
 * construção do DTO.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { saoPauloDateRange } from "@/lib/dashboard/date";

const EXPORT_ROW_CAP = 20_000;

export interface ExportFilters {
  q?: string;
  type?: string;
  status?: string;
  area?: string;
  clientId?: number;
  responsibleId?: number;
  createdFrom?: string;
  createdTo?: string;
  ids?: number[];
}

export async function findClientIdsForExport(
  filters: ExportFilters,
): Promise<number[]> {
  if (filters.ids?.length) return filters.ids;

  const where: Prisma.ClientWhereInput = {};
  if (filters.type === "PF" || filters.type === "PJ") where.type = filters.type;
  if (filters.status === "active") where.isActive = true;
  if (filters.status === "inactive") where.isActive = false;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const digits = filters.q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
      ...(digits
        ? [{ cpf: { contains: digits } }, { cnpj: { contains: digits } }]
        : []),
    ];
  }

  const rows = await prisma.client.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}

export async function findProcessIdsForExport(
  filters: ExportFilters,
): Promise<number[]> {
  if (filters.ids?.length) return filters.ids;

  const where: Prisma.ProcessWhereInput = {};
  if (filters.area) where.area = filters.area;
  if (filters.status) where.status = filters.status;
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    const digits = filters.q.replace(/\D/g, "");
    where.OR = [
      { processNumber: { contains: digits || filters.q } },
      { opposingParty: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  const rows = await prisma.process.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}

export async function findAgreementIdsForExport(
  filters: ExportFilters,
): Promise<number[]> {
  if (filters.ids?.length) return filters.ids;

  const where: Prisma.AgreementWhereInput = {};
  if (filters.type === "receita" || filters.type === "despesa")
    where.type = filters.type;
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.responsibleId) where.responsibleId = filters.responsibleId;
  if (filters.createdFrom || filters.createdTo) {
    where.createdAt = saoPauloDateRange(filters.createdFrom, filters.createdTo);
  }
  if (filters.q) {
    where.OR = [
      { agreementNumber: { contains: filters.q, mode: "insensitive" } },
      { client: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  const rows = await prisma.agreement.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
    take: EXPORT_ROW_CAP,
  });
  return rows.map((r) => r.id);
}
