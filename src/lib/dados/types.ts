/**
 * Tipos compartilhados do motor de importação/exportação em massa (Excel).
 * Um único motor (src/lib/dados/*) atende Clientes, Processos e Acordos por
 * meio de um EntityAdapter por entidade — resolução de identidade, diff e
 * execução de linha são as mesmas para as três; só o adapter muda.
 */

export const ENTITY_KINDS = ["Client", "Process", "Agreement"] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export const ENTITY_LABELS: Record<EntityKind, string> = {
  Client: "Clientes",
  Process: "Processos",
  Agreement: "Acordos",
};

/** Segmento em português usado nas rotas (/api/painel/dados/{slug}/...). */
export const ENTITY_SLUGS: Record<EntityKind, string> = {
  Client: "clientes",
  Process: "processos",
  Agreement: "acordos",
};

export const SLUG_TO_ENTITY: Record<string, EntityKind> = {
  clientes: "Client",
  processos: "Process",
  acordos: "Agreement",
};

export function isEntitySlug(
  value: string,
): value is keyof typeof SLUG_TO_ENTITY {
  return value in SLUG_TO_ENTITY;
}

export const IMPORT_MODES = [
  "CREATE_ONLY",
  "UPDATE_ONLY",
  "UPSERT",
  "VALIDATE_ONLY",
] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

export const IMPORT_MODE_LABELS: Record<ImportMode, string> = {
  CREATE_ONLY: "Cadastrar somente novos registros",
  UPDATE_ONLY: "Atualizar somente registros existentes",
  UPSERT: "Cadastrar novos e atualizar existentes",
  VALIDATE_ONLY: "Validar arquivo sem importar",
};

export const DEFAULT_IMPORT_MODE: ImportMode = "UPSERT";

export const EMPTY_CELL_POLICIES = ["IGNORE", "CLEAR"] as const;
export type EmptyCellPolicy = (typeof EMPTY_CELL_POLICIES)[number];

export const DEFAULT_EMPTY_CELL_POLICY: EmptyCellPolicy = "IGNORE";

export const BATCH_STATUSES = [
  "PENDING",
  "VALIDATING",
  "VALIDATED",
  "PROCESSING",
  "COMPLETED",
  "COMPLETED_WITH_ERRORS",
  "CANCELED",
  "FAILED",
  "ROLLED_BACK",
] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  PENDING: "Aguardando",
  VALIDATING: "Validando",
  VALIDATED: "Validado",
  PROCESSING: "Processando",
  COMPLETED: "Concluído",
  COMPLETED_WITH_ERRORS: "Concluído com erros",
  CANCELED: "Cancelado",
  FAILED: "Falhou",
  ROLLED_BACK: "Revertido",
};

/** Estados terminais — o lote não muda mais sozinho a partir daqui. */
export const TERMINAL_BATCH_STATUSES: BatchStatus[] = [
  "VALIDATED",
  "COMPLETED",
  "COMPLETED_WITH_ERRORS",
  "CANCELED",
  "FAILED",
  "ROLLED_BACK",
];

export const ROW_STATUSES = [
  "VALID",
  "CREATED",
  "UPDATED",
  "SKIPPED_NO_CHANGE",
  "SKIPPED_EXISTING",
  "WARNING",
  "ERROR",
] as const;
export type RowStatus = (typeof ROW_STATUSES)[number];

/** Início da mensagem de linha CRIADA com aviso ("revisar") — o status
 * continua CREATED para o desfazer importação alcançá-la. */
export const REVIEW_PREFIX = "Revisar:";

/** Linhas que entram na planilha de erros: com erro e importadas para revisar. */
export function errorOrReviewRowsWhere(batchId: number) {
  return {
    batchId,
    OR: [
      { status: "ERROR" },
      { status: "CREATED", errorMessage: { startsWith: REVIEW_PREFIX } },
    ],
  };
}

export const ROW_STATUS_LABELS: Record<RowStatus, string> = {
  VALID: "Válida",
  CREATED: "Criada",
  UPDATED: "Atualizada",
  SKIPPED_NO_CHANGE: "Sem alteração",
  SKIPPED_EXISTING: "Já existe (ignorada)",
  WARNING: "Aviso",
  ERROR: "Erro",
};

export const MATCHED_BY = [
  "ID",
  "EXTERNAL_CODE",
  "DOCUMENT",
  "NUMBER",
  "NONE",
] as const;
export type MatchedBy = (typeof MATCHED_BY)[number];

export const MATCHED_BY_LABELS: Record<MatchedBy, string> = {
  ID: "ID do sistema",
  EXTERNAL_CODE: "Código externo",
  DOCUMENT: "CPF/CNPJ",
  NUMBER: "Número",
  NONE: "—",
};

export type FieldValueType =
  | "string"
  | "int"
  | "money"
  | "date"
  | "boolean"
  | "enum";

export interface LabeledOption {
  value: string;
  label: string;
}

export type ColumnListSource =
  // Lista configurável (Configurações). Quando não há nenhuma opção ativa
  // cadastrada, usa `fallback` — mesmo comportamento de `useSystemOptions()`.
  | { kind: "systemOption"; optionKind: string; fallback?: LabeledOption[] }
  | { kind: "enum"; values: readonly string[]; labels?: Record<string, string> }
  | { kind: "userLookup" }
  | { kind: "none" };

/** Descreve uma coluna do modelo Excel e o campo do sistema correspondente. */
export interface ColumnDef {
  /** Chave interna (nome do campo no MappedRow), ex.: "cpf", "clientId". */
  key: string;
  /** Rótulo exibido no cabeçalho da planilha e no mapeamento manual. */
  header: string;
  /** Explicação curta — usada na aba "Instruções". */
  description: string;
  valueType: FieldValueType;
  example?: string;
  listSource?: ColumnListSource;
  /** Só para exibição/instruções — a validação real é sempre feita pelo schema Zod do módulo. */
  required?: boolean;
  requiredNote?: string;
  /** Aparece só na exportação (referência de leitura); reimportar não usa. */
  readOnly?: boolean;
  /** Só relevante ao criar (ex.: plano de parcelamento de um Acordo novo). */
  createOnly?: boolean;
  /** Usado na resolução de identidade (documentado nas Instruções). */
  identifier?: boolean;
  width?: number;
}

/** Linha já traduzida de "cabeçalho do Excel" para "chave do sistema". */
export type MappedRow = Record<string, unknown>;

export interface FieldChange {
  field: string;
  label: string;
  before: unknown;
  after: unknown;
}

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; errors: { field: string; message: string }[] };

export type IdentityResolution =
  // Nenhum identificador bateu — elegível para criação, se o modo permitir.
  | { status: "not_found" }
  // Um ID foi informado explicitamente e não existe — SEMPRE erro (nunca
  // cai para outro identificador; um ID errado é um engano do usuário, não
  // um registro novo).
  | { status: "invalid_id"; providedId: number }
  | { status: "found"; id: number; matchedBy: MatchedBy }
  | { status: "ambiguous"; matchedBy: MatchedBy; candidateIds: number[] };

/**
 * Contrato que cada entidade (Cliente/Processo/Acordo) implementa para o
 * motor genérico. Toda regra de validação/criação real é delegada para o
 * módulo já existente da entidade (nunca duplicada aqui).
 */
export interface InstructionBlock {
  title: string;
  lines: string[];
}

export interface EntityAdapter<
  TRecord = unknown,
  TCreate = unknown,
  TUpdate = unknown,
> {
  kind: EntityKind;
  label: string;
  sheetName: string;
  columns: ColumnDef[];
  /** Blocos extras (além da lista de colunas) para a aba "Instruções". */
  instructions?: InstructionBlock[];

  resolveIdentity(row: MappedRow): Promise<IdentityResolution>;
  // Assíncronos: Processo/Acordo resolvem o cliente (e o Acordo o processo)
  // por ID/código externo/documento via consulta ao banco como parte da
  // validação — não dá para ser síncrono.
  buildCreateInput(row: MappedRow): Promise<ValidationResult<TCreate>>;
  buildUpdateInput(
    row: MappedRow,
    existing: TRecord,
    policy: EmptyCellPolicy,
  ): Promise<ValidationResult<TUpdate>>;
  diffFields(existing: TRecord, input: TUpdate): FieldChange[];

  /** Avisos que na tela pediriam confirmação (duplicidade, data fora da
   * faixa…). Na importação não bloqueiam: a linha é importada e marcada
   * "revisar", com os avisos no relatório. */
  createWarnings?(input: TCreate): Promise<string[]>;
  create(input: TCreate, actorId: number): Promise<TRecord>;
  update(id: number, input: TUpdate, actorId: number): Promise<TRecord>;

  getById(id: number): Promise<TRecord | null>;
  countDependents(id: number): Promise<number>;
  remove(id: number, actorId: number): Promise<void>;

  toExportRow(record: TRecord): Record<string, unknown>;
}

export interface ProcessRowParams<
  TRecord = unknown,
  TCreate = unknown,
  TUpdate = unknown,
> {
  adapter: EntityAdapter<TRecord, TCreate, TUpdate>;
  row: MappedRow;
  rowNumber: number;
  mode: ImportMode;
  emptyCellPolicy: EmptyCellPolicy;
  actorId: number;
  batchId: number;
  /** true = pré-visualização (não grava nada); false = execução real. */
  dryRun: boolean;
  /**
   * Só usado pela "importação completa": identidades (documento/código
   * externo) presentes em planilhas anteriores do MESMO arquivo, ainda não
   * commitadas — permite mostrar "válida, dependência será criada nesta
   * importação" em vez de erro, na pré-visualização.
   */
  pendingIdentities?: Set<string>;
}

export interface ProcessRowResult {
  rowNumber: number;
  status: RowStatus;
  entityId: number | null;
  matchedBy: MatchedBy | null;
  errorMessage: string | null;
  fieldChanges: FieldChange[] | null;
  rawData: MappedRow;
}
