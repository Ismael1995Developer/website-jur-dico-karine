export interface LawyerDTO {
  id: number;
  name: string;
  oab: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  active: boolean;
  /** Percentual padrão ao vincular a um processo (null = sem padrão). */
  defaultPercentage: number | null;
  defaultIncludeSuccumbency: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PARTICIPATION_TYPES = [
  "percentual_contratual",
  "percentual_sucumbencia",
  "percentual_ambos",
  "fixo",
] as const;
export type ParticipationType = (typeof PARTICIPATION_TYPES)[number];

export interface ProcessPartnerLawyerDTO {
  id: number;
  processId: number;
  lawyerId: number;
  lawyerName: string;
  lawyerOab: string | null;
  participationType: ParticipationType;
  percentage: number | null;
  fixedAmount: number | null;
  includeSuccumbency: boolean;
  agreementDate: string | null;
  notes: string | null;
  /** Valor previsto de participação — estimativa calculada sobre os
   * honorários brutos e a sucumbência do processo (ver `partner-calc.ts`). */
  estimatedShare: number;
  /** Já repassado (soma dos lançamentos de repasse pagos). */
  paidOut: number;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerFinancialSummary {
  /** Base de honorários que vale HOJE (acordo vigente substitui a previsão
   * do cadastro — ver `computeContractualFeeBase`). */
  grossFees: number;
  partnerShare: number;
  netFees: number;
  /** Previsão original do cadastro de honorários — preservada mesmo quando
   * o acordo assume o lugar dela. */
  estimatedFees: number;
  /** Honorários contratuais das parcelas de acordo vigentes. */
  agreementFees: number;
  /** `true` quando o acordo substituiu a previsão original. */
  replacedByAgreement: boolean;
}
