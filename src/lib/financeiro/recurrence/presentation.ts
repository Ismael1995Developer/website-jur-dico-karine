/**
 * Apresentação das despesas recorrentes (F3) — textos e regras de tela,
 * PUROS e seguros no navegador. As regras de negócio continuam no backend
 * (F2): aqui só se decide o que MOSTRAR, nunca algo mais permissivo que a API.
 */

import { formatLongDateBR, formatMonthYearBR } from "@/lib/datas";
import type { RecurrenceStatus } from "./rules";
import { RECURRENCE_FREQUENCIES, type RecurrenceFrequency } from "./schedule";

/* -------------------------------- frequência ------------------------------- */

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  MONTHLY: "Mensal",
  WEEKLY: "Semanal",
  YEARLY: "Anual",
};

export const FREQUENCY_OPTIONS = RECURRENCE_FREQUENCIES.map((value) => ({
  value,
  label: FREQUENCY_LABELS[value],
}));

const UNITS: Record<RecurrenceFrequency, [string, string]> = {
  MONTHLY: ["mês", "meses"],
  WEEKLY: ["semana", "semanas"],
  YEARLY: ["ano", "anos"],
};

/** "mês" / "meses", "semana" / "semanas", "ano" / "anos". */
export function intervalUnit(
  frequency: RecurrenceFrequency,
  interval: number,
): string {
  const [singular, plural] = UNITS[frequency];
  return interval === 1 ? singular : plural;
}

/** Frequência + intervalo em português de gente: "Mensal", "A cada 3 meses",
 * "Quinzenal (a cada 2 semanas)", "Anual". */
export function frequencyDescription(
  frequency: RecurrenceFrequency,
  interval: number,
): string {
  if (interval === 1) return FREQUENCY_LABELS[frequency];
  if (frequency === "WEEKLY" && interval === 2) {
    return "Quinzenal (a cada 2 semanas)";
  }
  return `A cada ${interval} ${intervalUnit(frequency, interval)}`;
}

export const DUE_DAY_CLAMP_HINT =
  "Se o mês não tiver este dia, será utilizado o último dia do mês (ex.: dia 31 → 28 ou 29 em fevereiro).";

/** Mostrado só quando se aplica (ex.: início 25/10, dia 5 → 1º em 05/11). */
export const START_NEXT_PERIOD_HINT =
  "O dia de vencimento deste mês já é anterior à data de início: o primeiro lançamento será criado no próximo período.";

/**
 * Como os próximos lançamentos são mantidos. Honesto com e sem o agendador
 * externo (rota /api/cron/financial-recurrences): não promete que a geração
 * automática já está ativa no ambiente.
 */
export const SYNC_EXPLANATION =
  "O sistema mantém os próximos lançamentos da recorrência. A sincronização manual pode ser usada para atualizar imediatamente.";

export const WEEKLY_DUE_HINT =
  "Na recorrência semanal, o vencimento cai sempre no mesmo dia da semana da data de início.";

/** "Vence todo dia 20", "Vence todo ano em 29/02", "Vence toda segunda-feira". */
export function dueDescription(
  frequency: RecurrenceFrequency,
  dueDay: number | null,
  startDate: string,
): string {
  if (frequency === "WEEKLY") {
    const weekday = formatLongDateBR(startDate, {}, "").split(",")[0];
    return weekday ? `Vence toda ${weekday}` : "Vence toda semana";
  }
  const day = dueDay ?? Number(startDate.slice(8, 10));
  if (frequency === "YEARLY") {
    return `Vence todo ano em ${String(day).padStart(2, "0")}/${startDate.slice(5, 7)}`;
  }
  return `Vence todo dia ${day}`;
}

/** Período de uma ocorrência: "09/2026", "2026", "Semana 40 de 2026". */
export function periodLabel(
  frequency: RecurrenceFrequency,
  period: string,
): string {
  if (frequency === "MONTHLY") return formatMonthYearBR(period, period);
  if (frequency === "YEARLY") return period;
  const match = /^(\d{4})-W(\d{2})$/.exec(period);
  return match ? `Semana ${Number(match[2])} de ${match[1]}` : period;
}

/* ---------------------------------- status --------------------------------- */

export const RECURRENCE_STATUS_META: Record<
  RecurrenceStatus,
  { label: string; badge: string; description: string }
> = {
  ATIVA: {
    label: "Ativa",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
    description: "Gera os próximos lançamentos.",
  },
  PAUSADA: {
    label: "Pausada",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    description: "Não gera novos lançamentos até ser reativada.",
  },
  ENCERRADA: {
    label: "Encerrada",
    badge: "border-gray-300 bg-gray-100 text-gray-700",
    description: "Definitiva: não gera lançamentos e não pode ser reativada.",
  },
};

/* --------------------------- permissões e ações ---------------------------- */

/** Permissões de tela do recurso `finance` — calculadas no servidor (mesma
 * regra do menu lateral). A API continua sendo a autoridade. */
export interface FinanceUiPermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export const NO_FINANCE_PERMISSIONS: FinanceUiPermissions = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canDelete: false,
};

export interface RecurrenceActionFlags {
  edit: boolean;
  pause: boolean;
  resume: boolean;
  end: boolean;
  delete: boolean;
}

/**
 * Ações visíveis por status e permissão:
 * - ATIVA: editar, pausar, encerrar; PAUSADA: editar, reativar, encerrar;
 * - ENCERRADA: só visualizar (nunca reativar);
 * - excluir só quando a API permitiria: regra sem nenhum lançamento.
 */
export function recurrenceActions(
  recurrence: { status: string; counts: { total: number } },
  permissions: FinanceUiPermissions,
): RecurrenceActionFlags {
  const open = recurrence.status !== "ENCERRADA";
  return {
    edit: permissions.canEdit && open,
    pause: permissions.canEdit && recurrence.status === "ATIVA",
    resume: permissions.canEdit && recurrence.status === "PAUSADA",
    end: permissions.canEdit && open,
    delete: permissions.canDelete && open && recurrence.counts.total === 0,
  };
}

/* ------------------------------- confirmações ------------------------------ */

export type RecurrenceConfirmAction = "PAUSE" | "RESUME" | "END" | "DELETE";

export const RECURRENCE_CONFIRMATIONS: Record<
  RecurrenceConfirmAction,
  {
    title: string;
    message: string;
    confirmText: string;
    variant: "danger" | "warning" | "info";
  }
> = {
  PAUSE: {
    title: "Pausar esta recorrência?",
    message:
      "Novos lançamentos deixarão de ser gerados.\nOs lançamentos futuros ainda não pagos serão cancelados — o do período atual é mantido.\nLançamentos pagos e o histórico serão preservados.",
    confirmText: "Pausar",
    variant: "warning",
  },
  RESUME: {
    title: "Reativar esta recorrência?",
    message:
      "O sistema voltará a gerar os próximos lançamentos.\nLançamentos cancelados pela pausa a partir do período atual voltam a ficar em aberto; os períodos que passaram durante a pausa não serão lançados.\nCancelamentos manuais não serão reabertos.",
    confirmText: "Reativar",
    variant: "info",
  },
  END: {
    title: "Encerrar esta recorrência?",
    message:
      "Ela não poderá ser reativada.\nOs lançamentos futuros ainda não pagos serão cancelados; o histórico será preservado.\nPara voltar a lançar esta despesa no futuro será necessário criar uma nova recorrência.",
    confirmText: "Encerrar recorrência",
    variant: "danger",
  },
  DELETE: {
    title: "Excluir esta recorrência?",
    message:
      "Ela ainda não gerou nenhum lançamento e será removida definitivamente.\nEsta ação não pode ser desfeita.",
    confirmText: "Excluir",
    variant: "danger",
  },
};

/** Fluxo das ações de estado: pedir só abre a confirmação; a chamada à API
 * acontece SOMENTE como efeito do "confirmar". */
export type RecurrenceActionFlowState = {
  pending: RecurrenceConfirmAction | null;
  busy: boolean;
};

export type RecurrenceActionFlowEvent =
  | { type: "request"; action: RecurrenceConfirmAction }
  | { type: "cancel" }
  | { type: "confirm" }
  | { type: "done" };

export const IDLE_ACTION_FLOW: RecurrenceActionFlowState = {
  pending: null,
  busy: false,
};

export function recurrenceActionFlow(
  state: RecurrenceActionFlowState,
  event: RecurrenceActionFlowEvent,
): { state: RecurrenceActionFlowState; run: RecurrenceConfirmAction | null } {
  switch (event.type) {
    case "request":
      return state.busy
        ? { state, run: null }
        : { state: { pending: event.action, busy: false }, run: null };
    case "cancel":
      return state.busy
        ? { state, run: null }
        : { state: IDLE_ACTION_FLOW, run: null };
    case "confirm":
      return state.pending && !state.busy
        ? { state: { pending: state.pending, busy: true }, run: state.pending }
        : { state, run: null };
    case "done":
      return { state: IDLE_ACTION_FLOW, run: null };
  }
}

export const EDIT_PROPAGATION_CONFIRMATION = {
  title: "Aplicar alterações aos próximos lançamentos?",
  message:
    "As alterações serão aplicadas aos lançamentos futuros automáticos ainda não pagos e não personalizados. Lançamentos já pagos ou ajustados manualmente serão preservados.",
  confirmText: "Salvar alterações",
} as const;

export const STRUCTURAL_LOCKED_MESSAGE =
  "Para alterar a frequência, o intervalo ou a data de início, encerre esta recorrência e crie uma nova.";

export const OCCURRENCE_CANCEL_NOTE =
  "Cancelar este lançamento não cancela toda a recorrência — só pula este período.";

/** Resultado de "Sincronizar recorrências" para o usuário. */
export function syncResultMessage(result: {
  recurrences: number;
  created: number;
}): string {
  if (result.recurrences === 0) {
    return "Nenhuma recorrência ativa para sincronizar.";
  }
  if (result.created === 0) {
    return "Tudo em dia: nenhum lançamento novo.";
  }
  return result.created === 1
    ? "1 lançamento gerado."
    : `${result.created} lançamentos gerados.`;
}
