/**
 * Pipelines (fluxos) do Kanban de Ações por área do Direito — resolução de
 * pipeline e de etapa. Modelo em docs/painel/pipelines.md.
 *
 * Regra central: cada pipeline repete as keys RESERVADAS (NOVA,
 * PROTOCOLAR_INICIAL, PROTOCOLADA, CONCLUIDA, CANCELADA). Toda checagem do
 * tipo `stage.key in TERMINAL` continua válida; o que muda é que BUSCAR uma
 * etapa pela key exige saber o pipeline — sempre por aqui.
 */

import type { DbClient } from "@/lib/db-transaction";
import { ACTION_TYPE_GROUPS } from "./action-types";

export const GENERAL_PIPELINE_KEY = "GERAL";

export const PIPELINE_KINDS = [
  "GERAL",
  "JUDICIAL",
  "ADMINISTRATIVO",
  "PRE_PROCESSUAL",
] as const;
export type PipelineKind = (typeof PIPELINE_KINDS)[number];

export const PIPELINE_KIND_LABELS: Record<PipelineKind, string> = {
  GERAL: "Geral",
  JUDICIAL: "Judicial",
  ADMINISTRATIVO: "Administrativo",
  PRE_PROCESSUAL: "Pré-processual",
};

/** Áreas de `Process.area` sem pipeline próprio → área equivalente (ou
 * nulo = Geral). */
const AREA_ALIASES: Record<string, string | null> = {
  penal: "criminal",
  consumidor: "civil",
  empresarial: null,
  outros: null,
};

/** Grupo do "Tipo da ação" (ACTION_TYPE_GROUPS.area) → slug de área. */
const ACTION_GROUP_AREA: Record<string, string | null> = {
  Trabalhista: "trabalhista",
  Previdenciário: "previdenciario",
  "Família e Sucessões": "familia",
  Cível: "civil",
  Consumidor: "civil",
  Criminal: "criminal",
  Outros: null,
};

export function normalizeArea(area: string | null | undefined): string | null {
  const slug = (area ?? "").trim().toLowerCase();
  if (!slug) return null;
  return slug in AREA_ALIASES ? AREA_ALIASES[slug] : slug;
}

/** Área pelo tipo da ação (só tipos da lista; texto livre → nulo). */
export function areaFromActionType(actionType: string | null | undefined) {
  const wanted = (actionType ?? "").trim();
  if (!wanted) return null;
  const group = ACTION_TYPE_GROUPS.find((item) => item.types.includes(wanted));
  return group ? (ACTION_GROUP_AREA[group.area] ?? null) : null;
}

export class PipelineError extends Error {
  constructor(
    message: string,
    public status = 400,
    public payload?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function getGeneralPipelineId(db: DbClient): Promise<number> {
  const pipeline = await db.legalActionPipeline.findUnique({
    where: { key: GENERAL_PIPELINE_KEY },
    select: { id: true },
  });
  if (!pipeline) {
    throw new PipelineError(
      'Pipeline "Geral" do Kanban de Ações não está configurado.',
      500,
    );
  }
  return pipeline.id;
}

/** Pipeline padrão (ativo) da área; sem área ou sem padrão → Geral. */
export async function defaultPipelineIdForArea(
  db: DbClient,
  area: string | null | undefined,
): Promise<number> {
  const slug = normalizeArea(area);
  if (slug) {
    const pipeline = await db.legalActionPipeline.findFirst({
      where: { area: slug, active: true, isDefaultForArea: true },
      select: { id: true },
    });
    if (pipeline) return pipeline.id;
  }
  return getGeneralPipelineId(db);
}

/** Área da ação nova: a do processo vinculado; sem processo, a do grupo do
 * tipo da ação; senão Geral. */
export async function resolvePipelineIdForNewAction(
  db: DbClient,
  input: { processId?: number | null; actionType?: string | null },
): Promise<number> {
  let area: string | null = null;
  if (input.processId) {
    const process = await db.process.findUnique({
      where: { id: input.processId },
      select: { area: true },
    });
    area = process?.area ?? null;
  }
  if (!normalizeArea(area)) area = areaFromActionType(input.actionType);
  return defaultPipelineIdForArea(db, area);
}

/** Etapa ATIVA de um pipeline pela key. */
export async function findStageInPipeline(
  db: DbClient,
  pipelineId: number,
  key: string,
): Promise<{ id: number; key: string; pipelineId: number } | null> {
  return db.legalActionStage.findFirst({
    where: { pipelineId, key, active: true },
    select: { id: true, key: true, pipelineId: true },
  });
}

/**
 * Etapa com a `key` para algo de uma ÁREA (ex.: ação nascida de contrato).
 * Com `tenantId`, só etapas DESSE tenant (nunca a global nem a de outro
 * escritório — regra da 4B.1; as etapas semeadas herdam o tenant do Geral).
 * Entre as candidatas: pipeline padrão da área (+2) > Geral (+1) > outra.
 */
export async function findStageForArea(
  db: DbClient,
  args: { key: string; area?: string | null; tenantId?: string | null },
): Promise<{ id: number; pipelineId: number } | null> {
  const area = normalizeArea(args.area);
  const candidates = await db.legalActionStage.findMany({
    where: {
      key: args.key,
      active: true,
      pipeline: { active: true },
      ...(args.tenantId ? { tenantId: args.tenantId } : {}),
    },
    select: {
      id: true,
      pipelineId: true,
      pipeline: { select: { key: true, area: true, isDefaultForArea: true } },
    },
    orderBy: { id: "asc" },
  });
  let best: (typeof candidates)[number] | null = null;
  let bestScore = -1;
  for (const stage of candidates) {
    const score =
      (area && stage.pipeline.area === area && stage.pipeline.isDefaultForArea
        ? 2
        : 0) + (stage.pipeline.key === GENERAL_PIPELINE_KEY ? 1 : 0);
    if (score > bestScore) {
      best = stage;
      bestScore = score;
    }
  }
  return best ? { id: best.id, pipelineId: best.pipelineId } : null;
}
