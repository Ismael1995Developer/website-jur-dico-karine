/**
 * Bundle Trabalhista v1 — identidade e vocabulário de PRODUTO.
 *
 * O bundle é versionado como CONJUNTO: o runtime resolve o subfluxo pela key
 * declarada + a MESMA versão do pai, então qualquer mudança em qualquer
 * definition daqui exige nova versão de TODAS (trabalhista v2 → pericia v2…).
 * Casos que nasceram em v1 continuam em v1.
 *
 * As listas de tipos (perícia, audiência, recurso) são dados do template,
 * nunca da engine. Nada aqui é prazo ou regra processual.
 */

export const TRABALHISTA_BUNDLE_VERSION = 1;
export const TRABALHISTA_ENGINE_VERSION = 1;

/** WorkflowDefinition.key de cada definition do bundle. */
export const DEFINITION_KEYS = {
  TRABALHISTA: "trabalhista",
  PERICIA: "pericia",
  RECURSO: "recurso",
  AUDIENCIA: "audiencia",
} as const;

/** WorkflowInstance.subflowKey dos incidentes. */
export const SUBFLOW_KEYS = {
  PERICIA: "PERICIA",
  RECURSO: "RECURSO",
  AUDIENCIA: "AUDIENCIA",
} as const;

/** Papéis de CaseAssignment que a metadata dos nós pode pedir. */
export const ASSIGNEE_ROLES = ["TITULAR", "PROCESSUAL", "EXECUTOR"] as const;
export type AssigneeRole = (typeof ASSIGNEE_ROLES)[number];

/** Colunas do quadro do caso raiz (vários nós por coluna). */
export const ROOT_BOARD_COLUMNS = [
  "ANALISE",
  "CONTRATACAO",
  "PRE_PROCESSO",
  "EM_ANDAMENTO",
  "RECURSAL",
  "LIQUIDACAO",
  "EXECUCAO",
  "ACORDO",
  "ENCERRADO",
] as const;
export type RootBoardColumn = (typeof ROOT_BOARD_COLUMNS)[number];

/** Coluna única de cada subfluxo. */
export const SUBFLOW_BOARD_COLUMNS = {
  pericia: "PERICIA",
  recurso: "RECURSO",
  audiencia: "AUDIENCIA",
} as const;

/** closeReason dos END do caso raiz. */
export const ROOT_CLOSE_REASONS = [
  "NAO_SEGUIR",
  "ACORDO_QUITADO",
  "GANHO_PAGO",
  "IMPROCEDENTE_DEFINITIVO",
  "DESISTENCIA",
  "ARQUIVAMENTO",
  "PRESCRICAO",
  "OUTRO",
] as const;
export type RootCloseReason = (typeof ROOT_CLOSE_REASONS)[number];

/**
 * Status do Process em cada encerramento (regra de produto aprovada na 3A).
 * `null` = não mexe no Process. O handler real (Rodada 4) não faz nada
 * quando o caso ainda não tem Process (ex.: desistência antes do contrato).
 */
export const PROCESS_STATUS_ON_CLOSE: Readonly<
  Record<RootCloseReason, "finalizado" | "arquivado" | null>
> = {
  NAO_SEGUIR: null,
  ACORDO_QUITADO: "finalizado",
  GANHO_PAGO: "finalizado",
  IMPROCEDENTE_DEFINITIVO: "finalizado",
  DESISTENCIA: "arquivado",
  ARQUIVAMENTO: "arquivado",
  PRESCRICAO: "finalizado",
  OUTRO: null,
};

/** Como um caso já em andamento entra no fluxo (processo existente ou
 * migração): `context.entrada.fase` no START. Ausente = caso novo (análise). */
export const ENTRADA_FASES = [
  "CONHECIMENTO",
  "RECURSAL",
  "LIQUIDACAO",
  "EXECUCAO",
  "ACORDO",
] as const;

export const PERICIA_TIPOS = [
  "MEDICA",
  "INSALUBRIDADE",
  "PERICULOSIDADE",
  "AMBIENTE_TRABALHO",
  "OUTRA",
] as const;

export const AUDIENCIA_TIPOS = [
  "INICIAL_CONCILIACAO",
  "UNA",
  "INSTRUCAO",
  "CONCILIACAO",
  "PROSSEGUIMENTO",
  "OUTRA",
] as const;
/** Tipos cujo preparo inclui testemunhas e provas. */
export const AUDIENCIA_TIPOS_COM_INSTRUCAO = ["UNA", "INSTRUCAO"] as const;

/** Resultado da audiência = closeReason do END do subfluxo = `outcome` que
 * a raiz recebe no SUBFLOW_ENDED automático. */
export const AUDIENCIA_RESULTADOS = [
  "ACORDO",
  "INSTRUCAO_ENCERRADA",
  "NOVA_AUDIENCIA",
  "PERICIA",
  "PROSSEGUIMENTO",
  "OUTRO",
] as const;

export const RECURSO_MODOS = ["INTERPOSTO", "CONTRARRAZOES"] as const;

/**
 * Tipos de recurso — CONFIGURAÇÃO DE PRODUTO, não regra da engine.
 * VALIDAÇÃO JURÍDICA NECESSÁRIA: a lista pode crescer; OUTRO (com texto)
 * precisa existir sempre. Um tipo que chegue fora da lista (payload) é
 * aceito como está — o subfluxo só pergunta o tipo quando ele falta.
 */
export const RECURSO_TIPOS = [
  "ORDINARIO",
  "REVISTA",
  "AGRAVO_INSTRUMENTO",
  "AGRAVO_PETICAO",
  "EMBARGOS_DECLARACAO",
  "OUTRO",
] as const;
