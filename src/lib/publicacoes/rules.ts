/**
 * Motor de regras das publicações (Fase C): "categoria → etapa" POR
 * PIPELINE (`PipelineRule`), com modo:
 *
 * - OBSERVAR: só registra o que a regra faria (`PublicationSuggestion`
 *   OBSERVADA) — para validar regras com o trabalho real antes de ligar.
 * - SUGERIR: sugestão PENDENTE; alguém aceita ou recusa.
 * - AUTOMATICO: move o card NA HORA (status APLICADA, auditoria
 *   AUTO_MOVE_STAGE, "Desfazer" disponível) — somente se TODAS as guardas
 *   passarem; senão vira sugestão com o motivo (`reason`).
 *
 * Guardas da automática (qualquer uma barra → sugestão):
 * interruptor geral desligado; tarefa de caso (workflow); destino terminal ou
 * de encerramento; destino não está à frente da etapa atual (evita
 * retrocesso); publicação não é mais nova que a última mudança de etapa
 * (publicação antiga não rebaixa).
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { getSetting, setSetting } from "@/lib/integracoes/settings";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import { LegalActionError, moveLegalAction } from "@/lib/acoes/repository";
import { isPublicationCategory, type PublicationCategory } from "./classify";

export const AUTOMATION_SETTING = "sij_automacao_ativa";
export const SYNC_PAUSED_SETTING = "sij_sync_pausado";

export const RULE_MODES = ["OBSERVAR", "SUGERIR", "AUTOMATICO"] as const;
export type RuleMode = (typeof RULE_MODES)[number];

const TERMINAL = TERMINAL_ACTION_STAGE_KEYS as readonly string[];

export class RulesError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/* ------------------------------ interruptores ------------------------------ */

export interface AutomationSwitches {
  /** Liga as regras AUTOMATICO (desligado: elas só sugerem). */
  automationEnabled: boolean;
  /** Pausa a sincronização com o SIJ (cron e botão). */
  syncPaused: boolean;
}

export async function getAutomationSwitches(): Promise<AutomationSwitches> {
  const [automation, paused] = await Promise.all([
    getSetting(AUTOMATION_SETTING),
    getSetting(SYNC_PAUSED_SETTING),
  ]);
  return {
    automationEnabled: automation === "true",
    syncPaused: paused === "true",
  };
}

export async function setAutomationSwitches(
  patch: Partial<AutomationSwitches>,
  actorId: number,
): Promise<AutomationSwitches> {
  if (patch.automationEnabled !== undefined) {
    await setSetting(AUTOMATION_SETTING, String(patch.automationEnabled));
  }
  if (patch.syncPaused !== undefined) {
    await setSetting(SYNC_PAUSED_SETTING, String(patch.syncPaused));
  }
  await recordAudit({
    actorId,
    action: "SIJ_AUTOMATION_SWITCHES",
    entityType: "Setting",
    entityId: "sij",
    changes: patch as Prisma.InputJsonValue,
  });
  return getAutomationSwitches();
}

/* --------------------------------- regras --------------------------------- */

export interface PipelineRuleDTO {
  category: PublicationCategory;
  targetStageId: number;
  mode: RuleMode;
}

export interface PipelineRuleInput {
  category: PublicationCategory;
  /** Nulo = sem regra para a categoria. */
  targetStageId: number | null;
  mode: RuleMode;
}

export async function listPipelineRules(
  pipelineId: number,
  db: DbClient = prisma,
): Promise<PipelineRuleDTO[]> {
  const rows = await db.pipelineRule.findMany({
    where: { pipelineId, active: true },
    select: { category: true, targetStageId: true, mode: true },
    orderBy: { category: "asc" },
  });
  return rows.filter((row) =>
    isPublicationCategory(row.category),
  ) as PipelineRuleDTO[];
}

/**
 * Substitui as regras do pipeline pelas enviadas. Etapa precisa ser ativa e
 * do MESMO pipeline; AUTOMATICO nunca para etapa terminal/de encerramento
 * (encerrar exige confirmação humana).
 */
export async function savePipelineRules(
  pipelineId: number,
  rules: PipelineRuleInput[],
  actorId: number,
  db: DbClient = prisma,
): Promise<PipelineRuleDTO[]> {
  const pipeline = await db.legalActionPipeline.findUnique({
    where: { id: pipelineId },
    select: { active: true },
  });
  if (!pipeline?.active) throw new RulesError("Pipeline não encontrado", 404);
  const kept = rules.filter((rule) => rule.targetStageId !== null);
  const stages = await db.legalActionStage.findMany({
    where: {
      id: { in: kept.map((rule) => rule.targetStageId!) },
      pipelineId,
      active: true,
    },
    select: { id: true, key: true, name: true, isClosing: true },
  });
  const byId = new Map(stages.map((stage) => [stage.id, stage]));
  for (const rule of kept) {
    const stage = byId.get(rule.targetStageId!);
    if (!stage) {
      throw new RulesError(
        "Etapa de destino inválida: precisa ser uma etapa ativa deste fluxo.",
      );
    }
    if (
      rule.mode === "AUTOMATICO" &&
      (TERMINAL.includes(stage.key) || stage.isClosing)
    ) {
      throw new RulesError(
        `"${stage.name}" é etapa de encerramento: a regra pode sugerir, mas não mover sozinha.`,
      );
    }
  }
  await runInTransaction(db, async (tx) => {
    await tx.pipelineRule.deleteMany({
      where: {
        pipelineId,
        category: { notIn: kept.map((rule) => rule.category) },
      },
    });
    for (const rule of kept) {
      await tx.pipelineRule.upsert({
        where: { pipelineId_category: { pipelineId, category: rule.category } },
        update: {
          targetStageId: rule.targetStageId!,
          mode: rule.mode,
          active: true,
        },
        create: {
          pipelineId,
          category: rule.category,
          targetStageId: rule.targetStageId!,
          mode: rule.mode,
          createdById: actorId,
        },
      });
    }
    await recordAudit(
      {
        actorId,
        action: "SAVE_PIPELINE_RULES",
        entityType: "LegalActionPipeline",
        entityId: pipelineId,
        changes: { rules: kept } as unknown as Prisma.InputJsonValue,
      },
      tx,
    );
  });
  return listPipelineRules(pipelineId, db);
}

/* ------------------------------ aplicação --------------------------------- */

export interface RuleOutcome {
  suggested: number;
  applied: number;
  observed: number;
}

export interface PublicationForRules {
  id: number;
  processId: number | null;
  category: string;
  availableAt: Date;
}

/**
 * Aplica as regras de UMA publicação vinculada às ações (não terminais) do
 * processo. Idempotente: (publicação, ação) é único — repetir não duplica
 * nem move de novo. Ação que já tem sugestão PENDENTE para a mesma etapa
 * (de outra publicação) não ganha outra.
 */
export async function applyRulesForPublication(
  publication: PublicationForRules,
  db: DbClient = prisma,
): Promise<RuleOutcome> {
  const outcome: RuleOutcome = { suggested: 0, applied: 0, observed: 0 };
  if (!publication.processId) return outcome;
  if (!isPublicationCategory(publication.category)) return outcome;

  const actions = await db.legalAction.findMany({
    where: {
      processId: publication.processId,
      stage: { key: { notIn: [...TERMINAL] } },
    },
    select: {
      id: true,
      stageId: true,
      workflowInstanceId: true,
      stage: { select: { pipelineId: true, sortOrder: true } },
    },
  });
  if (!actions.length) return outcome;

  const rules = await db.pipelineRule.findMany({
    where: {
      category: publication.category,
      active: true,
      pipelineId: { in: [...new Set(actions.map((a) => a.stage.pipelineId))] },
    },
    select: {
      id: true,
      pipelineId: true,
      mode: true,
      targetStage: {
        select: {
          id: true,
          key: true,
          active: true,
          isClosing: true,
          sortOrder: true,
        },
      },
    },
  });
  const ruleOf = new Map(rules.map((rule) => [rule.pipelineId, rule]));
  let automationEnabled: boolean | null = null;

  for (const action of actions) {
    const rule = ruleOf.get(action.stage.pipelineId);
    const target = rule?.targetStage;
    if (!rule || !target?.active || target.id === action.stageId) continue;
    const base = {
      publicationId: publication.id,
      actionId: action.id,
      fromStageId: action.stageId,
      toStageId: target.id,
      ruleKey: publication.category,
      ruleId: rule.id,
      mode: rule.mode,
    };

    if (rule.mode === "OBSERVAR") {
      const created = await db.publicationSuggestion.createMany({
        data: [{ ...base, status: "OBSERVADA" }],
        skipDuplicates: true,
      });
      outcome.observed += created.count;
      continue;
    }

    let reason: string | null = null;
    if (rule.mode === "AUTOMATICO") {
      automationEnabled ??= (await getAutomationSwitches()).automationEnabled;
      reason = await automaticGuard({
        automationEnabled,
        action,
        target,
        availableAt: publication.availableAt,
        db,
      });
      if (!reason) {
        const moved = await moveAutomatically(base, db);
        if (moved === "APPLIED") {
          outcome.applied += 1;
          continue;
        }
        if (moved === "DUPLICATE") continue;
        reason = "A ação mudou de etapa durante a automação.";
      }
    }

    const pending = await db.publicationSuggestion.count({
      where: { actionId: action.id, toStageId: target.id, status: "PENDENTE" },
    });
    if (pending > 0) continue;
    const created = await db.publicationSuggestion.createMany({
      data: [{ ...base, status: "PENDENTE", reason }],
      skipDuplicates: true,
    });
    outcome.suggested += created.count;
  }
  return outcome;
}

async function automaticGuard(args: {
  automationEnabled: boolean;
  action: {
    id: number;
    workflowInstanceId: number | null;
    stage: { sortOrder: number };
  };
  target: { key: string; isClosing: boolean; sortOrder: number };
  availableAt: Date;
  db: DbClient;
}): Promise<string | null> {
  if (!args.automationEnabled) {
    return "Automação desligada (Configurações → SIJ): ficou como sugestão.";
  }
  if (args.action.workflowInstanceId !== null) {
    return "Tarefa de caso (workflow): só o caso move.";
  }
  if (TERMINAL.includes(args.target.key) || args.target.isClosing) {
    return "Etapa de encerramento exige confirmação.";
  }
  if (args.target.sortOrder <= args.action.stage.sortOrder) {
    return "O destino não está à frente da etapa atual (evita retrocesso).";
  }
  const last = await args.db.legalActionStageHistory.findFirst({
    where: { actionId: args.action.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (last && args.availableAt <= last.createdAt) {
    return "Publicação anterior à última mudança de etapa da ação.";
  }
  return null;
}

/** Move pela regra (mesmo caminho do Kanban, com `fromStageId`) e registra a
 * sugestão APLICADA — tudo ou nada. */
async function moveAutomatically(
  base: {
    publicationId: number;
    actionId: number;
    fromStageId: number;
    toStageId: number;
    ruleKey: string;
    ruleId: number;
    mode: string;
  },
  db: DbClient,
): Promise<"APPLIED" | "CONFLICT" | "DUPLICATE"> {
  try {
    await runInTransaction(db, async (tx) => {
      // Antes de mover: a mesma publicação já tratou esta ação? Nada a fazer.
      const existing = await tx.publicationSuggestion.count({
        where: { publicationId: base.publicationId, actionId: base.actionId },
      });
      if (existing > 0) throw new DuplicateSuggestion();
      await moveLegalAction(
        base.actionId,
        base.toStageId,
        null,
        tx,
        base.fromStageId,
      );
      const suggestion = await tx.publicationSuggestion.create({
        data: { ...base, status: "APLICADA", appliedAt: new Date() },
        select: { id: true },
      });
      await recordAudit(
        {
          actorId: null,
          action: "AUTO_MOVE_STAGE",
          entityType: "LegalAction",
          entityId: base.actionId,
          changes: {
            suggestionId: suggestion.id,
            ruleId: base.ruleId,
            publicationId: base.publicationId,
            fromStageId: base.fromStageId,
            toStageId: base.toStageId,
          },
        },
        tx,
      );
    });
    return "APPLIED";
  } catch (error) {
    if (error instanceof DuplicateSuggestion) return "DUPLICATE";
    if (error instanceof LegalActionError && error.status === 409)
      return "CONFLICT";
    throw error;
  }
}

class DuplicateSuggestion extends Error {}
