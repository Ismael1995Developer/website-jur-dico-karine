import type { RowDataPacket } from "mysql2/promise";
import { isMySqlConfigured, queryRows } from "@/lib/db/mysql";

interface AggregateRow extends RowDataPacket {
  totalLeads: number;
  uniqueLeads: number;
  avgScore: number;
  avgProbability: number;
}

interface ClassificationRow extends RowDataPacket {
  classification: "cold" | "warm" | "hot";
  total: number;
}

interface RecentLeadRow extends RowDataPacket {
  id: number;
  user_tracking_code: string;
  classification: "cold" | "warm" | "hot";
  score: number;
  probability: number;
  inferred_legal_type: string | null;
  source: string;
  created_at: Date;
}

export interface LeadsKpiData {
  totalLeads: number;
  uniqueLeads: number;
  avgScore: number;
  avgProbability: number;
  byClassification: Array<{
    classification: string;
    total: number;
  }>;
  recentLeads: Array<{
    id: number;
    trackingCode: string;
    classification: "cold" | "warm" | "hot";
    score: number;
    probability: number;
    legalType: string | null;
    source: string;
    createdAt: Date;
  }>;
}

export async function getLeadsKpiData(): Promise<LeadsKpiData> {
  if (!isMySqlConfigured()) {
    return {
      totalLeads: 0,
      uniqueLeads: 0,
      avgScore: 0,
      avgProbability: 0,
      byClassification: [],
      recentLeads: [],
    };
  }

  const [aggregateRows, classificationRows, recentRows] = await Promise.all([
    queryRows<AggregateRow>(
      `
        SELECT
          COUNT(*) AS totalLeads,
          COUNT(DISTINCT user_tracking_code) AS uniqueLeads,
          ROUND(AVG(score), 2) AS avgScore,
          ROUND(AVG(probability), 2) AS avgProbability
        FROM lead_behavior_events
      `,
    ),
    queryRows<ClassificationRow>(
      `
        SELECT classification, COUNT(*) AS total
        FROM lead_behavior_events
        GROUP BY classification
        ORDER BY total DESC
      `,
    ),
    queryRows<RecentLeadRow>(
      `
        SELECT
          id,
          user_tracking_code,
          classification,
          score,
          probability,
          inferred_legal_type,
          source,
          created_at
        FROM lead_behavior_events
        ORDER BY created_at DESC
        LIMIT 20
      `,
    ),
  ]);

  const aggregate = aggregateRows[0];

  return {
    totalLeads: aggregate?.totalLeads ?? 0,
    uniqueLeads: aggregate?.uniqueLeads ?? 0,
    avgScore: aggregate?.avgScore ?? 0,
    avgProbability: aggregate?.avgProbability ?? 0,
    byClassification: classificationRows.map((row) => ({
      classification: row.classification,
      total: row.total,
    })),
    recentLeads: recentRows.map((row) => ({
      id: row.id,
      trackingCode: row.user_tracking_code,
      classification: row.classification,
      score: row.score,
      probability: row.probability,
      legalType: row.inferred_legal_type,
      source: row.source,
      createdAt: row.created_at,
    })),
  };
}
