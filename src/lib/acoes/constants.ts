export const TERMINAL_ACTION_STAGE_KEYS = ["CONCLUIDA", "CANCELADA"] as const;

/**
 * Etapas que o código procura pela `key` — não podem ser excluídas
 * (desativadas) pelo Kanban. Renomear, recolorir e reordenar continua livre,
 * porque nada depende do nome nem da posição.
 * - NOVA: etapa inicial de toda ação nova e das tarefas do workflow.
 * - PROTOCOLAR_INICIAL: ação nascida de contrato assinado.
 * - PROTOCOLADA: ação avança para cá quando o processo recebe número.
 * - CONCLUIDA / CANCELADA: terminais (filtros de atraso, workflow).
 */
export const PROTECTED_ACTION_STAGE_KEYS = [
  "NOVA",
  "PROTOCOLAR_INICIAL",
  "PROTOCOLADA",
  ...TERMINAL_ACTION_STAGE_KEYS,
] as const;

/** Paleta das etapas — a mesma que o Kanban sabe desenhar. */
export const ACTION_STAGE_COLORS = [
  "slate",
  "gray",
  "blue",
  "indigo",
  "violet",
  "cyan",
  "green",
  "amber",
  "orange",
  "red",
  "rose",
] as const;

export type ActionStageColor = (typeof ACTION_STAGE_COLORS)[number];
