export interface ContractDTO {
  id: number;
  clientId: number;
  clientName: string;
  area: string;
  description: string | null;
  opposingParty: string | null;
  claimValue: number | null;
  priority: string;
  responsibleLawyerId: number | null;
  responsibleLawyerName: string | null;
  signedAt: string;
  /** FISICA | DIGITAL — nulo em contratos anteriores ao campo. */
  signatureMethod: string | null;
  notes: string | null;
  /** Automação disparada por este contrato — id da Ação "Protocolar
   * inicial" e do Pré-processo criados junto, na mesma transação. */
  legalActionId: number | null;
  processId: number | null;
  createdAt: string;
  updatedAt: string;
}
