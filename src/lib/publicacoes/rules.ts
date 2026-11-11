/**
 * Regras "categoria da publicação → etapa do Kanban" e geração das
 * sugestões de mudança de etapa.
 *
 * O mapa fica na Setting `publicacoes_regras_kanban` (JSON
 * `{ [categoria]: stageKey }`), editado pelo Admin em Configurações. Padrão
 * VAZIO: nenhuma sugestão até alguém configurar — etapas são configuráveis e
 * nenhuma é inventada aqui. Referência pela `key` da etapa (estável; nome e
 * posição mudam livremente).
 *
 * Sugestão NUNCA move nada: só registra `PublicationSuggestion` PENDENTE.
 */

import { prisma } from "@/lib/prisma";
import type { DbClient } from "@/lib/db-transaction";
import { getSetting, setSetting } from "@/lib/integracoes/settings";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { isPublicationCategory, type PublicationCategory } from "./classify";

export const KANBAN_RULES_SETTING = "publicacoes_regras_kanban";

export type KanbanRules = Partial<Record<PublicationCategory, string>>;

const TERMINAL = TERMINAL_ACTION_STAGE_KEYS as readonly string[];

/** Lê o mapa; valor ausente/corrompido = sem regras (nunca lança). */
export async function getKanbanRules(): Promise<KanbanRules> {
  const raw = await getSetting(KANBAN_RULES_SETTING);
  if (!raw) return {};
  try {
    return sanitizeRules(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function sanitizeRules(value: unknown): KanbanRules {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const rules: KanbanRules = {};
  for (const [category, stageKey] of Object.entries(value)) {
    if (isPublicationCategory(category) && typeof stageKey === "string") {
      const key = stageKey.trim();
      if (key) rules[category] = key;
    }
  }
  return rules;
}

export class KanbanRulesError extends Error {
  status = 400;
}

/** Valida contra as etapas atuais: ativa e não terminal. */
export async function saveKanbanRules(
  rules: KanbanRules,
  db: DbClient = prisma,
): Promise<KanbanRules> {
  const clean = sanitizeRules(rules);
  const keys = [...new Set(Object.values(clean))] as string[];
  if (keys.length) {
    const stages = await db.legalActionStage.findMany({
      where: { key: { in: keys }, active: true },
      select: { key: true },
    });
    const valid = new Set(stages.map((stage) => stage.key));
    for (const key of keys) {
      if (!valid.has(key) || TERMINAL.includes(key)) {
        throw new KanbanRulesError(
          `Etapa "${key}" não existe, está inativa ou é terminal (Concluída/Cancelada nunca são sugeridas).`,
        );
      }
    }
  }
  await setSetting(KANBAN_RULES_SETTING, JSON.stringify(clean));
  return clean;
}

/**
 * Gera as sugestões de UMA publicação vinculada. Idempotente: a chave única
 * (publicação, ação) impede duplicar; e uma ação que já tem sugestão
 * PENDENTE para a mesma etapa (vinda de outra publicação) não ganha outra.
 * Devolve quantas sugestões NOVAS foram criadas.
 */
export async function createSuggestionsForPublication(
  publication: { id: number; processId: number | null; category: string },
  rules: KanbanRules,
  db: DbClient = prisma,
): Promise<number> {
  if (!publication.processId) return 0;
  if (!isPublicationCategory(publication.category)) return 0;
  const targetKey = rules[publication.category];
  if (!targetKey || TERMINAL.includes(targetKey)) return 0;

  const actions = await db.legalAction.findMany({
    where: {
      processId: publication.processId,
      stage: { key: { notIn: [...TERMINAL] } },
    },
    select: {
      id: true,
      stageId: true,
      stage: { select: { pipelineId: true } },
    },
  });
  if (!actions.length) return 0;

  // A etapa de destino é a de MESMA key no pipeline de CADA ação — nunca uma
  // etapa de outro fluxo. Pipeline sem essa etapa: sem sugestão.
  const targets = await db.legalActionStage.findMany({
    where: {
      key: targetKey,
      active: true,
      pipelineId: { in: [...new Set(actions.map((a) => a.stage.pipelineId))] },
    },
    select: { id: true, pipelineId: true },
  });
  const targetOf = new Map(targets.map((t) => [t.pipelineId, t.id]));
  const candidates = actions
    .map((action) => ({
      action,
      toStageId: targetOf.get(action.stage.pipelineId),
    }))
    .filter(
      (item): item is { action: (typeof actions)[number]; toStageId: number } =>
        item.toStageId !== undefined && item.toStageId !== item.action.stageId,
    );
  if (!candidates.length) return 0;

  const alreadyPending = await db.publicationSuggestion.findMany({
    where: {
      actionId: { in: candidates.map((item) => item.action.id) },
      toStageId: { in: candidates.map((item) => item.toStageId) },
      status: "PENDENTE",
    },
    select: { actionId: true, toStageId: true },
  });
  const skip = new Set(
    alreadyPending.map((row) => `${row.actionId}:${row.toStageId}`),
  );

  const data = candidates
    .filter((item) => !skip.has(`${item.action.id}:${item.toStageId}`))
    .map((item) => ({
      publicationId: publication.id,
      actionId: item.action.id,
      fromStageId: item.action.stageId,
      toStageId: item.toStageId,
      ruleKey: publication.category,
    }));
  if (!data.length) return 0;
  const result = await db.publicationSuggestion.createMany({
    data,
    skipDuplicates: true,
  });
  return result.count;
}
