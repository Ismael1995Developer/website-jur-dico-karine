/**
 * Distribuição das ações EXISTENTES (todas nascidas no pipeline Geral) para
 * os pipelines por área — operação do Admin, nunca automática na migration.
 *
 * 1. Prévia (`planPipelineDistribution`): para cada ação do Geral, a área
 *    (processo → tipo da ação), o pipeline e a etapa de destino — ou o motivo
 *    de ficar no Geral. Nada é gravado.
 * 2. Aplicar (`applyPipelineDistribution`): só as ações confirmadas na prévia
 *    e que continuam na mesma etapa; histórico de etapa + AuditLog por ação,
 *    todas com o mesmo `batchId`.
 * 3. Desfazer (`undoPipelineDistribution`): devolve à etapa de origem as
 *    ações do lote que não foram movidas depois.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { TERMINAL_ACTION_STAGE_KEYS } from "./constants";
import {
  GENERAL_PIPELINE_KEY,
  areaFromActionType,
  normalizeArea,
} from "./pipelines";

const TERMINAL: readonly string[] = TERMINAL_ACTION_STAGE_KEYS;
const STALE_CLOSED_MS = 365 * 24 * 60 * 60 * 1000;
const CHUNK = 200;

/** Etapa do Geral → key de destino. `AFTER_PROTOCOLADA` = primeira etapa
 * depois de "Protocolada" no pipeline de destino. Ausente = fica no Geral. */
const STAGE_MAP: Record<string, string> = {
  NOVA: "NOVA",
  ANALISE: "NOVA",
  DOCUMENTOS_PENDENTES: "NOVA",
  EM_PREPARACAO: "PROTOCOLAR_INICIAL",
  PROTOCOLAR_INICIAL: "PROTOCOLAR_INICIAL",
  PROTOCOLADA: "PROTOCOLADA",
  EM_ANDAMENTO: "AFTER_PROTOCOLADA",
  CONCLUIDA: "CONCLUIDA",
  CANCELADA: "CANCELADA",
};

export interface DistributionItem {
  actionId: number;
  title: string;
  clientName: string;
  fromStage: { id: number; key: string; name: string };
  area: string | null;
  areaSource: "PROCESSO" | "TIPO" | null;
  toPipeline: { id: number; name: string } | null;
  toStage: { id: number; name: string } | null;
  /** Por que fica no Geral (nulo = vai mudar). */
  reason: string | null;
}

export interface DistributionPlan {
  items: DistributionItem[];
  summary: {
    total: number;
    toMove: number;
    staying: number;
    byPipeline: Array<{ pipelineId: number; name: string; count: number }>;
  };
}

interface TargetStage {
  id: number;
  key: string;
  name: string;
  sortOrder: number;
}

function pickTarget(stages: TargetStage[], wanted: string): TargetStage | null {
  if (wanted === "AFTER_PROTOCOLADA") {
    const protocolada = stages.find((stage) => stage.key === "PROTOCOLADA");
    if (!protocolada) return null;
    return (
      stages
        .filter(
          (stage) =>
            stage.sortOrder > protocolada.sortOrder &&
            !TERMINAL.includes(stage.key),
        )
        .sort((a, b) => a.sortOrder - b.sortOrder)[0] ?? null
    );
  }
  return stages.find((stage) => stage.key === wanted) ?? null;
}

export async function planPipelineDistribution(
  now: Date = new Date(),
): Promise<DistributionPlan> {
  const [actions, pipelines] = await Promise.all([
    prisma.legalAction.findMany({
      where: { stage: { pipeline: { key: GENERAL_PIPELINE_KEY } } },
      select: {
        id: true,
        title: true,
        actionType: true,
        processId: true,
        workflowInstanceId: true,
        updatedAt: true,
        client: { select: { name: true } },
        process: { select: { area: true } },
        stage: { select: { id: true, key: true, name: true } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.legalActionPipeline.findMany({
      where: { active: true, area: { not: null } },
      select: {
        id: true,
        name: true,
        area: true,
        kind: true,
        isDefaultForArea: true,
        sortOrder: true,
        stages: {
          where: { active: true },
          select: { id: true, key: true, name: true, sortOrder: true },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
  ]);

  const items: DistributionItem[] = actions.map((action) => {
    const base = {
      actionId: action.id,
      title: action.title,
      clientName: action.client.name,
      fromStage: action.stage,
    };
    const stay = (
      reason: string,
      area: string | null = null,
      areaSource: DistributionItem["areaSource"] = null,
    ): DistributionItem => ({
      ...base,
      area,
      areaSource,
      toPipeline: null,
      toStage: null,
      reason,
    });

    if (action.workflowInstanceId !== null) {
      return stay("Tarefa de caso (workflow) — fica no Geral.");
    }
    if (
      TERMINAL.includes(action.stage.key) &&
      now.getTime() - action.updatedAt.getTime() > STALE_CLOSED_MS
    ) {
      return stay("Encerrada há mais de 1 ano.");
    }
    const processArea = normalizeArea(action.process?.area);
    const typeArea = areaFromActionType(action.actionType);
    const area = processArea ?? typeArea;
    const areaSource = processArea ? "PROCESSO" : typeArea ? "TIPO" : null;
    if (!area) return stay("Sem área identificada (processo/tipo da ação).");

    const candidates = pipelines.filter((pipeline) => pipeline.area === area);
    // Com processo, prefere o fluxo JUDICIAL da área; senão, o padrão.
    const pipeline =
      (action.processId
        ? candidates.find((candidate) => candidate.kind === "JUDICIAL")
        : undefined) ??
      candidates.find((candidate) => candidate.isDefaultForArea) ??
      candidates[0];
    if (!pipeline)
      return stay(
        `Nenhum pipeline ativo para a área "${area}".`,
        area,
        areaSource,
      );

    const wanted = STAGE_MAP[action.stage.key];
    const target = wanted ? pickTarget(pipeline.stages, wanted) : null;
    if (!target) {
      return stay(
        `Etapa "${action.stage.name}" sem equivalente em "${pipeline.name}".`,
        area,
        areaSource,
      );
    }
    return {
      ...base,
      area,
      areaSource,
      toPipeline: { id: pipeline.id, name: pipeline.name },
      toStage: { id: target.id, name: target.name },
      reason: null,
    };
  });

  const byPipeline = new Map<
    number,
    { pipelineId: number; name: string; count: number }
  >();
  for (const item of items) {
    if (!item.toPipeline) continue;
    const entry = byPipeline.get(item.toPipeline.id) ?? {
      pipelineId: item.toPipeline.id,
      name: item.toPipeline.name,
      count: 0,
    };
    entry.count += 1;
    byPipeline.set(item.toPipeline.id, entry);
  }
  const toMove = items.filter((item) => item.toStage).length;
  return {
    items,
    summary: {
      total: items.length,
      toMove,
      staying: items.length - toMove,
      byPipeline: [...byPipeline.values()],
    },
  };
}

/**
 * Aplica a distribuição às ações CONFIRMADAS (`actionIds`, vindas da prévia).
 * O plano é recalculado: ação que mudou de etapa desde a prévia é pulada.
 */
export async function applyPipelineDistribution(
  actionIds: number[],
  actorId: number,
): Promise<{ batchId: string; moved: number; skipped: number }> {
  const wanted = new Set(actionIds);
  const plan = await planPipelineDistribution();
  const items = plan.items.filter(
    (item) => item.toStage && wanted.has(item.actionId),
  );
  const batchId = randomUUID();
  let moved = 0;
  for (let i = 0; i < items.length; i += CHUNK) {
    const chunk = items.slice(i, i + CHUNK);
    moved += await prisma.$transaction(
      async (tx) => {
        let count = 0;
        for (const item of chunk) {
          const result = await tx.legalAction.updateMany({
            where: { id: item.actionId, stageId: item.fromStage.id },
            data: { stageId: item.toStage!.id },
          });
          if (result.count === 0) continue; // movida por alguém desde a prévia
          count += 1;
          await tx.legalActionStageHistory.create({
            data: {
              actionId: item.actionId,
              fromStageId: item.fromStage.id,
              toStageId: item.toStage!.id,
              changedById: actorId,
            },
          });
          await recordAudit(
            {
              actorId,
              action: "DISTRIBUTE_PIPELINE",
              entityType: "LegalAction",
              entityId: item.actionId,
              changes: {
                batchId,
                fromStageId: item.fromStage.id,
                toStageId: item.toStage!.id,
                toPipelineId: item.toPipeline!.id,
                area: item.area,
                areaSource: item.areaSource,
              },
            },
            tx,
          );
        }
        return count;
      },
      { timeout: 60_000, maxWait: 20_000 },
    );
  }
  await recordAudit({
    actorId,
    action: "DISTRIBUTE_PIPELINES",
    entityType: "LegalActionPipeline",
    entityId: batchId,
    changes: { moved, requested: actionIds.length },
  });
  return { batchId, moved, skipped: actionIds.length - moved };
}

/** Desfaz um lote: volta à etapa de origem quem ainda está na de destino. */
export async function undoPipelineDistribution(
  batchId: string,
  actorId: number,
): Promise<{ reverted: number; skipped: number }> {
  const logs = await prisma.auditLog.findMany({
    where: {
      action: "DISTRIBUTE_PIPELINE",
      entityType: "LegalAction",
      changes: { path: ["batchId"], equals: batchId },
    },
    select: { entityId: true, changes: true },
  });
  let reverted = 0;
  for (let i = 0; i < logs.length; i += CHUNK) {
    const chunk = logs.slice(i, i + CHUNK);
    reverted += await prisma.$transaction(
      async (tx) => {
        let count = 0;
        for (const log of chunk) {
          const changes = log.changes as {
            fromStageId?: number;
            toStageId?: number;
          };
          if (!changes?.fromStageId || !changes.toStageId) continue;
          const actionId = Number(log.entityId);
          const result = await tx.legalAction.updateMany({
            where: { id: actionId, stageId: changes.toStageId },
            data: { stageId: changes.fromStageId },
          });
          if (result.count === 0) continue; // mexida depois da distribuição
          count += 1;
          await tx.legalActionStageHistory.create({
            data: {
              actionId,
              fromStageId: changes.toStageId,
              toStageId: changes.fromStageId,
              changedById: actorId,
            },
          });
          await recordAudit(
            {
              actorId,
              action: "UNDO_DISTRIBUTE_PIPELINE",
              entityType: "LegalAction",
              entityId: actionId,
              changes: { batchId },
            },
            tx,
          );
        }
        return count;
      },
      { timeout: 60_000, maxWait: 20_000 },
    );
  }
  return { reverted, skipped: logs.length - reverted };
}

/** Últimos lotes aplicados (para o botão "Desfazer"). */
export async function listDistributionBatches(limit = 5) {
  const rows = await prisma.auditLog.findMany({
    where: {
      action: "DISTRIBUTE_PIPELINES",
      entityType: "LegalActionPipeline",
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { entityId: true, createdAt: true, changes: true },
  });
  return rows.map((row) => ({
    batchId: row.entityId,
    createdAt: row.createdAt.toISOString(),
    moved: (row.changes as { moved?: number } | null)?.moved ?? 0,
  }));
}
