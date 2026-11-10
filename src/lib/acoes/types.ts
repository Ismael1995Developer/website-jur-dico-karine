export interface LegalActionStageDTO {
  id: number;
  key: string;
  name: string;
  color: string;
  sortOrder: number;
  active: boolean;
  /** Usada por regra de negócio (pela `key`): não pode ser excluída. */
  protected?: boolean;
  /** Total de ações na etapa (sem filtro de escopo) — só na listagem de
   * etapas pedida por administrador. */
  actionCount?: number;
}

export interface LegalActionChecklistDTO {
  id: number;
  title: string;
  completed: boolean;
  position: number;
  required: boolean;
  /** Nulo em item não concluído — e em itens legados concluídos antes deste
   * campo existir (data real desconhecida). */
  completedAt: string | null;
  completedById: number | null;
}

export interface LegalActionHistoryDTO {
  id: number;
  fromStage: string | null;
  toStage: string;
  changedBy: string | null;
  createdAt: string;
}

export interface LegalActionDTO {
  id: number;
  title: string;
  actionType: string;
  clientId: number;
  clientName: string;
  company: string | null;
  contractSignedAt: string | null;
  processId: number | null;
  processNumber: string | null;
  responsibleId: number | null;
  responsibleName: string | null;
  priority: "baixa" | "normal" | "alta" | "urgente";
  dueDate: string | null;
  description: string | null;
  notes: string | null;
  stage: LegalActionStageDTO;
  checklist: LegalActionChecklistDTO[];
  documents: { id: number; title: string }[];
  /** Preenchido = TAREFA de um caso do workflow (conclusão/cancelamento só
   * pelo caso); nulo = ação avulsa, com o comportamento de sempre. */
  workflowInstanceId: number | null;
  /** Sugestões de etapa PENDENTES vindas de publicações (caixa do SIJ). */
  pendingSuggestions?: number;
  history?: LegalActionHistoryDTO[];
  isLate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LegalActionListResult {
  actions: LegalActionDTO[];
  stages: LegalActionStageDTO[];
  total: number;
  page: number;
  pageSize: number;
  /** Mostra os controles de etapa (criar, editar, reordenar, excluir). A
   * barreira real é o `requireAdmin` de cada rota. */
  canManageStages?: boolean;
}
