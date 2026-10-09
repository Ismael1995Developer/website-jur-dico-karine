import type { EntryStatus } from "@/lib/financeiro/entry-status";
import type { AgreementAggregateStatus, AgreementStatus } from "./status";

export interface AgreementInstallmentDTO {
  id: number;
  agreementId: number;
  financialEntryId: number;
  installmentNumber: number;
  installmentTotal: number;
  /** Valor do acordo desta parcela (bruto) = baseAmount+adjustmentAmount-discountAmount. */
  amount: number;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  isCustomized: boolean;
  customNote: string | null;
  /** Honorários contratuais (parte do escritório). */
  feeAmount: number;
  /** Honorários sucumbenciais (parte do escritório). */
  succumbencyFeeAmount: number;
  /** Derivado: amount - feeAmount - succumbencyFeeAmount. Nunca é receita do
   * escritório — é o valor repassado ao cliente (ver ClientCaseReceipt). */
  clientAmount: number;
  /** Participação dos advogados parceiros nos honorários desta parcela —
   * herdada do PROCESSO (ver `partnerShareOnInstallment`). Também não é
   * receita do escritório. */
  partnerShareAmount: number;
  /** honorários + sucumbência - participação dos parceiros: o que fica de
   * fato com o escritório. */
  officeNetAmount: number;
  /** Justificativa gravada quando o honorário passa do valor da parcela. */
  feeOverrideReason: string | null;
  /** Repasses ao parceiro já baixados nesta parcela. */
  partnerPaidOut: number;
  /** Parte do parceiro sobre o que já foi recebido, menos o repassado. */
  partnerShareDue: number;
  dueDate: string;
  paidAt: string | null;
  paidAmount: number | null;
  /** Saldo em aberto (o valor todo sem baixa; a diferença no parcial). */
  remainingAmount: number;
  /** Baixa com valor pago menor que o valor da parcela. */
  isPartial: boolean;
  canceledAt: string | null;
  /** Baixa preservada no cancelamento (soft cancel). */
  canceledPaidAt: string | null;
  canceledPaidAmount: number | null;
  /** Status da tela de Acordos: previsto (vence depois de hoje), pendente
   * (vence hoje), atrasado, parcial, pago, cancelado. */
  status: AgreementStatus;
  /** O MESMO lançamento no vocabulário do Financeiro: pendente (previsto
   * ou pendente acima), vencido (= atrasado), parcial, pago, cancelado. */
  financeStatus: EntryStatus;
  createdAt: string;
  updatedAt: string;
}

/** Advogado parceiro do PROCESSO do acordo, com a fatia que lhe cabe nos
 * honorários deste acordo. O acordo não tem cadastro próprio de parceiro —
 * a participação é sempre herdada do processo. */
export interface AgreementPartnerDTO {
  id: number;
  lawyerName: string;
  lawyerOab: string | null;
  participationType: string;
  percentage: number | null;
  includeSuccumbency: boolean;
  shareAmount: number;
}

export interface AgreementDTO {
  id: number;
  agreementNumber: string;
  type: "receita" | "despesa";
  notes: string | null;
  clientId: number;
  clientName: string;
  company: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  createdAt: string;
  updatedAt: string;
  installments: AgreementInstallmentDTO[];
  /** Parceiros herdados do processo (vazio quando não há) — escritório com
   * 100% dos honorários é exatamente esta lista vazia. */
  partners: AgreementPartnerDTO[];
  /** Honorários contratuais das parcelas vigentes (exclui canceladas). */
  feeTotal: number;
  /** Sucumbência das parcelas vigentes. */
  succumbencyTotal: number;
  /** Soma das participações dos parceiros sobre esses honorários. */
  partnerShareTotal: number;
}

/** Uma linha da listagem de Acordos = UM acordo (agrupando todas as suas
 * parcelas). Os números aqui são agregados; as parcelas em si só são
 * buscadas sob demanda, ao expandir a linha (GET /api/painel/acordos/:id). */
export interface AgreementSummaryRow {
  id: number;
  agreementNumber: string;
  type: "receita" | "despesa";
  clientId: number;
  clientName: string;
  company: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  createdAt: string;
  updatedAt: string;
  /** Total de parcelas do acordo (inclui canceladas). */
  installmentCount: number;
  /** Quantas parcelas já foram pagas. */
  paidCount: number;
  /** Soma do valor das parcelas ativas (exclui canceladas). */
  totalAmount: number;
  /** Soma do valor efetivamente recebido nas parcelas pagas. */
  paidAmount: number;
  /** Vencimento da próxima parcela ainda não paga/cancelada, ou `null`
   * quando não há nenhuma (acordo quitado ou totalmente cancelado). */
  nextDueDate: string | null;
  status: AgreementAggregateStatus;
}

export interface AgreementTotals {
  previsto: number;
  pago: number;
  pendente: number;
  atrasado: number;
}

/** Indicadores da listagem de Acordos, sempre separados por natureza
 * financeira (nunca um total bruto misturando as três) — ver
 * `office-revenue.ts`. `office` = honorários contratuais + sucumbenciais
 * MENOS a participação dos parceiros (receita real do escritório);
 * `partner` = a fatia dos advogados parceiros; `client` = restante,
 * repassado ao cliente. Os três somados = valor bruto dos acordos. */
export interface AgreementSplitTotals {
  office: AgreementTotals;
  client: AgreementTotals;
  partner: AgreementTotals;
}

export interface AgreementPeriod {
  /** 1-12, ou null quando o período é o ano inteiro. */
  month: number | null;
  year: number;
}

export interface AgreementListResult {
  rows: AgreementSummaryRow[];
  totals: AgreementSplitTotals;
  total: number;
  page: number;
  pageSize: number;
  /** Período efetivamente usado para calcular `totals` (eco do backend —
   * evita divergência entre o relógio do cliente e o do servidor). */
  period: AgreementPeriod;
}
