/**
 * Repositório de investimento em marketing (lançamento manual — Rentabilidade
 * Épico 16). CRUD simples com auditoria; a análise (CPL/CAC/ROAS por canal)
 * fica em `src/lib/rentabilidade`, que só LÊ este módulo.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { decimalToNumber } from "@/lib/money";
import { parseBrazilDate } from "@/lib/acordos/status";
import type {
  CreateMarketingInvestmentInput,
  UpdateMarketingInvestmentInput,
} from "./validation";
import type {
  MarketingInvestmentDTO,
  MarketingInvestmentFilters,
} from "./types";
import type { MarketingChannel } from "./channels";

export class MarketingInvestmentError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const investmentInclude = {
  createdBy: { select: { name: true } },
} satisfies Prisma.MarketingInvestmentInclude;

type InvestmentWithRelations = Prisma.MarketingInvestmentGetPayload<{
  include: typeof investmentInclude;
}>;

function toDTO(row: InvestmentWithRelations): MarketingInvestmentDTO {
  return {
    id: row.id,
    channel: row.channel as MarketingChannel,
    campaign: row.campaign,
    platform: row.platform,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
    amount: decimalToNumber(row.amount),
    notes: row.notes,
    externalCampaignId: row.externalCampaignId,
    externalAccountId: row.externalAccountId,
    createdById: row.createdById,
    createdByName: row.createdBy?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listMarketingInvestments(
  tenantId: string,
  filters: MarketingInvestmentFilters = {},
): Promise<MarketingInvestmentDTO[]> {
  const where: Prisma.MarketingInvestmentWhereInput = { tenantId };
  if (filters.channel) where.channel = filters.channel;
  // Investimento "ativo no período" = intervalo [startDate,endDate] cruza o
  // período do filtro (não exige que caiba inteiro dentro dele).
  if (filters.from) where.endDate = { gte: filters.from };
  if (filters.to) where.startDate = { lte: filters.to };

  const rows = await prisma.marketingInvestment.findMany({
    where,
    include: investmentInclude,
    orderBy: { startDate: "desc" },
  });
  return rows.map(toDTO);
}

export async function getMarketingInvestment(
  id: number,
  tenantId: string,
): Promise<MarketingInvestmentDTO | null> {
  const row = await prisma.marketingInvestment.findFirst({
    where: { id, tenantId },
    include: investmentInclude,
  });
  return row ? toDTO(row) : null;
}

export async function createMarketingInvestment(
  input: CreateMarketingInvestmentInput,
  tenantId: string,
  actorId: number,
): Promise<MarketingInvestmentDTO> {
  const row = await prisma.marketingInvestment.create({
    data: {
      tenantId,
      channel: input.channel,
      campaign: input.campaign ?? null,
      platform: input.platform ?? null,
      startDate: parseBrazilDate(input.startDate),
      endDate: parseBrazilDate(input.endDate),
      amount: input.amount,
      notes: input.notes ?? null,
      externalCampaignId: input.externalCampaignId ?? null,
      externalAccountId: input.externalAccountId ?? null,
      createdById: actorId,
    },
    include: investmentInclude,
  });
  await recordAudit({
    actorId,
    action: "MARKETING_INVESTMENT_CREATED",
    entityType: "MarketingInvestment",
    entityId: row.id,
    changes: { channel: input.channel, amount: input.amount },
  });
  return toDTO(row);
}

export async function updateMarketingInvestment(
  id: number,
  tenantId: string,
  input: UpdateMarketingInvestmentInput,
  actorId: number,
): Promise<MarketingInvestmentDTO> {
  const existing = await prisma.marketingInvestment.findFirst({
    where: { id, tenantId },
  });
  if (!existing)
    throw new MarketingInvestmentError("Investimento não encontrado", 404);

  const row = await prisma.marketingInvestment.update({
    where: { id },
    data: {
      channel: input.channel,
      campaign: input.campaign ?? null,
      platform: input.platform ?? null,
      startDate: parseBrazilDate(input.startDate),
      endDate: parseBrazilDate(input.endDate),
      amount: input.amount,
      notes: input.notes ?? null,
      externalCampaignId: input.externalCampaignId ?? null,
      externalAccountId: input.externalAccountId ?? null,
    },
    include: investmentInclude,
  });
  await recordAudit({
    actorId,
    action: "MARKETING_INVESTMENT_UPDATED",
    entityType: "MarketingInvestment",
    entityId: id,
    changes: { channel: input.channel, amount: input.amount },
  });
  return toDTO(row);
}

export async function deleteMarketingInvestment(
  id: number,
  tenantId: string,
  actorId: number,
): Promise<void> {
  const existing = await prisma.marketingInvestment.findFirst({
    where: { id, tenantId },
  });
  if (!existing)
    throw new MarketingInvestmentError("Investimento não encontrado", 404);

  await prisma.marketingInvestment.delete({ where: { id } });
  await recordAudit({
    actorId,
    action: "MARKETING_INVESTMENT_DELETED",
    entityType: "MarketingInvestment",
    entityId: id,
    changes: { channel: existing.channel, amount: existing.amount },
  });
}
