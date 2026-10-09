/**
 * Regras de estado das despesas recorrentes (F2) — funções PURAS.
 *
 *   ATIVA ──pausar──▶ PAUSADA ──reativar──▶ ATIVA
 *   ATIVA/PAUSADA ──encerrar──▶ ENCERRADA (definitivo: não reativa; para
 *   voltar, cria-se outra regra)
 *
 * Só ATIVA gera ocorrências.
 */

export const RECURRENCE_STATUSES = ["ATIVA", "PAUSADA", "ENCERRADA"] as const;
export type RecurrenceStatus = (typeof RECURRENCE_STATUSES)[number];

export type RecurrenceAction = "PAUSE" | "RESUME" | "END" | "EDIT";

/** Marca de cancelamento automático em FinancialEntry.cancelSource. */
export const RECURRENCE_CANCEL_SOURCE = {
  PAUSE: "RECURRENCE_PAUSE",
  END: "RECURRENCE_END",
} as const;

/** Motivo visível no lançamento cancelado automaticamente. */
export const RECURRENCE_CANCEL_REASON = {
  PAUSE: "Recorrência pausada",
  END: "Recorrência encerrada",
} as const;

export const RECURRENCE_MESSAGES = {
  notFound: "Recorrência não encontrada",
  deleteWithEntries:
    "Esta recorrência já gerou lançamentos e não pode ser excluída — o histórico financeiro é preservado. Encerre a recorrência.",
  structuralLocked:
    "Frequência, intervalo e data de início não podem mudar depois que a recorrência gerou lançamentos. Encerre a recorrência e crie outra.",
  weeklyDueDay:
    "Recorrência semanal vence na própria data da série — não há dia de vencimento para alterar.",
  occurrenceDelete:
    'Este lançamento foi gerado por uma despesa recorrente e não pode ser excluído (a sincronização o recriaria). Use "Cancelar" para pular este período.',
  fromPeriodPast:
    '"Esta e as próximas" vale a partir do mês atual — meses anteriores não mudam.',
} as const;

/** Mensagem do bloqueio, ou `null` se a ação é permitida no estado atual. */
export function transitionError(
  status: string,
  action: RecurrenceAction,
): string | null {
  if (status === "ENCERRADA") {
    return action === "RESUME"
      ? "Recorrência encerrada não pode ser reativada. Crie uma nova recorrência."
      : "Recorrência encerrada não pode ser alterada.";
  }
  if (action === "PAUSE" && status !== "ATIVA") {
    return "Só uma recorrência ativa pode ser pausada.";
  }
  if (action === "RESUME" && status !== "PAUSADA") {
    return "Só uma recorrência pausada pode ser reativada.";
  }
  return null;
}

/** Ocorrência FUTURA: período posterior ao período atual. O período atual
 * nunca é cancelado/alterado automaticamente. Dentro de uma regra os
 * períodos têm formato de largura fixa — comparação de texto = cronológica. */
export function isFuturePeriod(period: string, currentPeriod: string): boolean {
  return period > currentPeriod;
}
