/**
 * Tipos compartilhados do módulo Financeiro (ERP — Fase E).
 * Entradas (create/update) inferidas dos schemas Zod em `./validation`.
 */

import type { FinancialEntry } from "@prisma/client";
import type { EntryStatus } from "./entry-status";

export const ENTRY_TYPES = ["receita", "despesa"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const RECEITA_CATEGORIES = [
  "honorarios_contratuais",
  "honorarios_sucumbenciais",
  "honorarios_exito",
  "consulta",
  "cobranca",
  "acordo",
  "outros",
] as const;

/** Despesas administrativas do escritório (Épico 02) — independentes de
 * cliente/processo. Chaves existentes (custas_processuais, deslocamento,
 * materiais, salarios, aluguel, impostos) são preservadas para não invalidar
 * lançamentos já cadastrados; só os rótulos de algumas foram refinados. */
export const DESPESA_CATEGORIES = [
  "pro_labore",
  "salarios",
  "prestadores",
  "aluguel",
  "condominio",
  "energia",
  "internet_telefonia",
  "softwares_sistemas",
  "contabilidade",
  "impostos",
  "marketing_publicidade",
  "tarifas_bancarias",
  "materiais",
  "deslocamento",
  "custas_processuais",
  "correspondentes",
  "reembolsos",
  "outros",
] as const;

export const PAYMENT_METHODS = [
  "pix",
  "transferencia",
  "dinheiro",
  "boleto",
  "cartao",
  "cheque",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Lançamento serializado (datas ISO) + status derivado e joins úteis.
 * `amount`/`paidAmount` são Decimal no banco (evita erro de arredondamento)
 * mas viram `number` aqui — a conversão acontece no repositório. */
export interface EntryDTO
  extends Omit<
    FinancialEntry,
    | "dueDate"
    | "paidAt"
    | "canceledAt"
    | "createdAt"
    | "updatedAt"
    | "amount"
    | "paidAmount"
  > {
  amount: number;
  paidAmount: number | null;
  dueDate: string;
  paidAt: string | null;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
  status: EntryStatus;
  clientName?: string | null;
  processNumber?: string | null;
}

export interface EntryListFilters {
  q?: string;
  type?: EntryType;
  status?: EntryStatus | "aberto";
  clientId?: number;
  from?: string;
  to?: string;
  page?: number;
}

/** Visão de caixa (somatórios globais). */
/**
 * Recorte do período selecionado na tela, sempre por data de VENCIMENTO —
 * é o que faz parcela futura de acordo aparecer no mês em que vence, e não
 * só quando (e se) for paga.
 *
 * `previsto = recebido + aReceber + atrasado` (mesmo eixo nos quatro).
 * Todos já líquidos de parceiros: `previsto = bruto - parceiros`.
 */
export interface FinancePeriodSummary {
  /** Honorários brutos do escritório no período (antes dos parceiros). */
  bruto: number;
  /** Participação dos advogados parceiros — não é receita do escritório. */
  parceiros: number;
  /** Receita líquida esperada no período (bruto - parceiros). */
  previsto: number;
  /** Parte do previsto que já foi recebida. */
  recebido: number;
  /** Ainda não recebida e ainda não vencida. */
  aReceber: number;
  /** Vencida sem recebimento. */
  atrasado: number;
  /** Despesas com vencimento no período (exclui repasse a parceiro). */
  despesas: number;
  despesasPagas: number;
  /** recebido - despesasPagas. */
  saldo: number;
  /** Eco do período aplicado (YYYY-MM-DD) — null = carteira inteira. */
  from: string | null;
  to: string | null;
}

export interface FinanceSummary {
  /** Carteira inteira (sem recorte de período) — "o que falta receber". */
  aReceber: number;
  recebido: number;
  aPagar: number;
  pago: number;
  saldo: number;
  /** Os mesmos números recortados pelo período selecionado. */
  periodo: FinancePeriodSummary;
}

/** Resumo de um título parcelado (Épico 04) — agregado sobre TODAS as
 * parcelas do grupo, não só as que aparecem na página filtrada atual. */
export interface InstallmentGroupSummary {
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  canceledCount: number;
  totalAmount: number;
  /** Vencimento da próxima parcela em aberto (não paga, não cancelada). */
  nextDueDate: string | null;
}

export interface EntryListResult {
  total: number;
  page: number;
  pageSize: number;
  summary: FinanceSummary;
  entries: EntryDTO[];
  /** Resumo por installmentGroupId, só para os grupos presentes em `entries`. */
  groupSummaries: Record<string, InstallmentGroupSummary>;
}

/** Detalhe: o lançamento + as parcelas do mesmo título (se houver). */
export interface EntryDetailResult {
  entry: EntryDTO;
  title: EntryDTO[];
  /** Regra que gerou o lançamento (despesa recorrente, F2/F3) — só leitura;
   * `null` em lançamento avulso/parcelado. */
  recurrence?: EntryRecurrenceRef | null;
}

export interface EntryRecurrenceRef {
  id: number;
  description: string;
  status: string;
}
