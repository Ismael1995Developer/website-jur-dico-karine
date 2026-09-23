/**
 * Drill-down Ad Set/Ad de UMA campanha Meta (Épico 27) — catálogo (nome/
 * status) vem do Postgres já sincronizado; os NÚMEROS (spend/impressões/
 * cliques/leads) são buscados ao vivo, escopados a essa única campanha e ao
 * período pedido — não persistidos historicamente (ver nota em
 * schema.prisma no model MarketingAdSet). Sem config, mostra só o catálogo
 * sem números, em vez de fingir dado que não temos.
 */

import { prisma } from "@/lib/prisma";
import { getMetaConfig } from "@/lib/integracoes/meta-config";
import {
  fetchMetaCampaignInsightsByLevel,
  getMetaReportedLeads,
  type MetaInsightRaw,
} from "@/lib/integracoes/meta";
import type { MetaCampaignDrillDownRow } from "@/lib/rentabilidade/types";

interface CatalogRow {
  externalId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
}

function emptyRow(
  row: CatalogRow,
  level: "adset" | "ad",
): MetaCampaignDrillDownRow {
  return {
    level,
    externalId: row.externalId,
    name: row.name,
    status: row.status,
    effectiveStatus: row.effectiveStatus,
    spend: 0,
    impressions: 0,
    clicks: 0,
    leadsMeta: 0,
  };
}

export async function getMetaCampaignDrillDown(
  campaignId: number,
  tenantId: string,
  level: "adset" | "ad",
  since: string,
  until: string,
): Promise<MetaCampaignDrillDownRow[]> {
  // Fase 1.2C — IDOR corrigido: findFirst({ id, adAccount: { tenantId } }),
  // antes findUnique({ id }) cru (campaignId vem direto da rota).
  const campaign = await prisma.marketingCampaign.findFirst({
    where: { id: campaignId, adAccount: { tenantId } },
    select: { externalCampaignId: true },
  });
  if (!campaign) return [];

  const catalog: CatalogRow[] =
    level === "adset"
      ? (
          await prisma.marketingAdSet.findMany({
            where: { campaignId },
            select: {
              externalAdSetId: true,
              name: true,
              status: true,
              effectiveStatus: true,
            },
          })
        ).map((r) => ({
          externalId: r.externalAdSetId,
          name: r.name,
          status: r.status,
          effectiveStatus: r.effectiveStatus,
        }))
      : (
          await prisma.marketingAd.findMany({
            where: { campaignId },
            select: {
              externalAdId: true,
              name: true,
              status: true,
              effectiveStatus: true,
            },
          })
        ).map((r) => ({
          externalId: r.externalAdId,
          name: r.name,
          status: r.status,
          effectiveStatus: r.effectiveStatus,
        }));

  const config = getMetaConfig();
  if (!config || !catalog.length)
    return catalog.map((row) => emptyRow(row, level));

  let insightsRaw: MetaInsightRaw[] = [];
  try {
    insightsRaw = await fetchMetaCampaignInsightsByLevel(
      config,
      campaign.externalCampaignId,
      level,
      since,
      until,
    );
  } catch {
    // Falha ao vivo (rate limit, etc.) — devolve só o catálogo em vez de
    // quebrar o drill-down inteiro; os números aparecem como indisponíveis.
    return catalog.map((row) => emptyRow(row, level));
  }

  const insightByExternalId = new Map<string, MetaInsightRaw>();
  for (const row of insightsRaw) {
    const key = level === "adset" ? row.adset_id : row.ad_id;
    if (key) insightByExternalId.set(key, row);
  }

  return catalog.map((row) => {
    const insight = insightByExternalId.get(row.externalId);
    if (!insight) return emptyRow(row, level);
    return {
      level,
      externalId: row.externalId,
      name: row.name,
      status: row.status,
      effectiveStatus: row.effectiveStatus,
      spend: Number(insight.spend) || 0,
      impressions: Number(insight.impressions) || 0,
      clicks: Number(insight.clicks) || 0,
      leadsMeta: getMetaReportedLeads(insight.actions),
    };
  });
}
