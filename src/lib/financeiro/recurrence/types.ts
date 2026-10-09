/**
 * DTOs das despesas recorrentes (F2) — só tipos, sem dependência de servidor
 * (a futura tela da F3 pode importar daqui).
 */

import type { EntryStatus } from "../entry-status";
import type { RecurrenceFrequency } from "./schedule";
import type { RecurrenceStatus } from "./rules";

export interface RecurrenceCounts {
  total: number;
  /** Não pagas e não canceladas. */
  open: number;
  paid: number;
  canceled: number;
}

export interface RecurrenceDTO {
  id: number;
  type: "despesa";
  description: string;
  amount: number;
  category: string;
  paymentMethod: string | null;
  notes: string | null;
  frequency: RecurrenceFrequency;
  interval: number;
  /** Dias civis "YYYY-MM-DD". */
  startDate: string;
  endDate: string | null;
  dueDay: number | null;
  /** Competência = mês do vencimento + offset (0 a -12). */
  competenceOffsetMonths: number;
  generateFrom: string;
  status: RecurrenceStatus;
  /** Instantes ISO. */
  pausedAt: string | null;
  endedAt: string | null;
  lastGeneratedAt: string | null;
  createdById: number | null;
  createdAt: string;
  updatedAt: string;
  counts: RecurrenceCounts;
  /** Próximo vencimento em aberto ("YYYY-MM-DD"), se houver. */
  nextDueDate: string | null;
}

/** Ocorrência materializada (um FinancialEntry da regra). */
export interface RecurrenceOccurrenceDTO {
  id: number;
  period: string;
  description: string;
  amount: number;
  /** ISO, como no EntryDTO do Financeiro. */
  dueDate: string;
  paidAt: string | null;
  paidAmount: number | null;
  canceledAt: string | null;
  cancelReason: string | null;
  cancelSource: string | null;
  status: EntryStatus;
}

export interface RecurrenceDetailDTO extends RecurrenceDTO {
  occurrences: RecurrenceOccurrenceDTO[];
}

export interface RecurrenceSyncResult {
  /** Regras ATIVAS processadas. */
  recurrences: number;
  /** FinancialEntry criados nesta sincronização. */
  created: number;
}
