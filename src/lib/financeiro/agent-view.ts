/**
 * Visão enxuta, só leitura, do Financeiro para integrações externas (GPT
 * personalizado do ChatGPT e outros agentes) — `GET /financeiro/lancamentos`
 * e `GET /financeiro/resumo`. Reaproveita `listEntries`/`computeSummary`:
 * mesmos filtros, mesma ordenação e os mesmos números da tela.
 *
 * Fica de fora o que a análise financeira não precisa: observações internas
 * (`notes`), motivo de cancelamento, número do processo, forma de pagamento
 * e ids internos (tenant, criador, recorrência, parceiro). Do cliente, só o
 * nome. Do acordo, só o necessário para conciliar a parcela: acordo, parcela,
 * honorário e valor do cliente. A descrição é texto livre e vai como está.
 *
 * Não é controle de acesso: a mesma permissão (Financeiro › Ver) também
 * libera `GET /financeiro` completo.
 */

import { dateOnlyKey } from "@/lib/datas";
import { CATEGORY_LABELS } from "./labels";
import type { EntryStatus } from "./entry-status";
import type { EntryDTO, EntryListResult, EntryType } from "./types";

export interface LeanFinanceEntry {
  id: number;
  type: EntryType;
  description: string;
  category: string | null;
  categoryLabel: string | null;
  amount: number;
  /** Total já pago/recebido (parcial ou integral); null em aberto. */
  paidAmount: number | null;
  /** Quanto falta: valor inteiro em aberto, a diferença no parcial, 0 pago. */
  remainingAmount: number;
  /** Dia civil (AAAA-MM-DD). */
  dueDate: string;
  /** Dia civil (AAAA-MM-DD) da baixa; null em aberto. */
  paidAt: string | null;
  /** Mês de competência "MM-AAAA"; null = mês do vencimento. */
  competenceMonth: string | null;
  status: EntryStatus;
  canceled: boolean;
  clientName: string | null;
  installmentNumber: number;
  installmentTotal: number;
  /** `null` quando o lançamento não é parcela de acordo. */
  agreementId: number | null;
  agreementInstallmentId: number | null;
  feeAmount: number | null;
  succumbencyFeeAmount: number | null;
  /** Valor da parcela menos o honorário contratual. Sucumbência não entra. */
  clientAmount: number | null;
}

export interface LeanEntryListResult {
  total: number;
  page: number;
  pageSize: number;
  nextCursor: string | null;
  entries: LeanFinanceEntry[];
}

export function toLeanEntry(entry: EntryDTO): LeanFinanceEntry {
  return {
    id: entry.id,
    type: entry.type as EntryType,
    description: entry.description,
    category: entry.category,
    categoryLabel: entry.category
      ? (CATEGORY_LABELS[entry.category] ?? entry.category)
      : null,
    amount: entry.amount,
    paidAmount: entry.paidAmount,
    remainingAmount: entry.remainingAmount,
    dueDate: dateOnlyKey(entry.dueDate) ?? entry.dueDate,
    paidAt: entry.paidAt ? (dateOnlyKey(entry.paidAt) ?? entry.paidAt) : null,
    competenceMonth: entry.competenceMonth ?? null,
    status: entry.status,
    canceled: entry.canceledAt !== null,
    clientName: entry.clientName ?? null,
    installmentNumber: entry.installmentNumber,
    installmentTotal: entry.installmentTotal,
    agreementId: entry.agreementId ?? null,
    agreementInstallmentId: entry.agreementInstallmentId ?? null,
    feeAmount: entry.feeAmount ?? null,
    succumbencyFeeAmount: entry.succumbencyFeeAmount ?? null,
    clientAmount: entry.clientAmount ?? null,
  };
}

export function toLeanList(
  result: Omit<EntryListResult, "summary" | "groupSummaries">,
): LeanEntryListResult {
  return {
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    nextCursor: result.nextCursor,
    entries: result.entries.map(toLeanEntry),
  };
}
