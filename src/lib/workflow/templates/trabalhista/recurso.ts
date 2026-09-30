/**
 * RECURSO v1 — uma PEÇA recursal (recurso interposto ou contrarrazões), não
 * o julgamento: o julgamento chega à raiz (FASE_RECURSAL recebe
 * DECISAO_RECURSAL), porque um acórdão costuma julgar os recursos das duas
 * partes de uma vez. Repetível: cada peça é uma instância (`sequence`).
 *
 *   ENTRADA ─(modo conhecido)→ CLASSIFICAR ; senão DEFINIR_MODO → CLASSIFICAR
 *   CLASSIFICAR ─(tipo informado)→ ROTEAR_ELABORACAO ; senão DEFINIR_TIPO
 *   ROTEAR_ELABORACAO → ELABORAR_CONTRARRAZOES | ELABORAR_RECURSO
 *   → REVISAR_PECA ─AJUSTES→ ROTEAR_ELABORACAO (nova tarefa)
 *                  └APROVADA→ PROTOCOLAR_PECA → PECA_PROTOCOLADA
 *
 * Tipo de recurso: lista de PRODUTO (RECURSO_TIPOS), aberta — tipo que já
 * chegue no contexto é aceito como está; OUTRO pede texto.
 */
import type { WorkflowDefinitionInput } from "../../definition/compile";
import type { WorkflowGraph, WorkflowNode } from "../../definition/schema";
import { responsibility as r } from "./capabilities";
import {
  DEFINITION_KEYS,
  RECURSO_MODOS,
  RECURSO_TIPOS,
  SUBFLOW_BOARD_COLUMNS,
  TRABALHISTA_BUNDLE_VERSION,
  TRABALHISTA_ENGINE_VERSION,
} from "./constants";
import {
  autoNode,
  decisionNode,
  endNode,
  fact,
  option,
  present,
  set,
  taskNode,
} from "./helpers";

const COL = SUBFLOW_BOARD_COLUMNS.recurso;

const TIPO_LABELS: Record<(typeof RECURSO_TIPOS)[number], string> = {
  ORDINARIO: "Recurso ordinário",
  REVISTA: "Recurso de revista",
  AGRAVO_INSTRUMENTO: "Agravo de instrumento",
  AGRAVO_PETICAO: "Agravo de petição",
  EMBARGOS_DECLARACAO: "Embargos de declaração",
  OUTRO: "Outro (descreva)",
};

const NODES: WorkflowNode[] = [
  autoNode({
    key: "ENTRADA",
    label: "Entrada da peça recursal",
    boardColumn: COL,
    routes: [
      {
        when: { fact: "recurso.modo", in: [...RECURSO_MODOS] },
        to: "CLASSIFICAR",
      },
    ],
    fallback: "DEFINIR_MODO",
  }),
  decisionNode({
    key: "DEFINIR_MODO",
    label: "Tipo de peça",
    boardColumn: COL,
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question:
      "É um recurso do cliente ou contrarrazões ao recurso da outra parte?",
    options: [
      option("INTERPOSTO", "Recurso do cliente", "CLASSIFICAR", {
        path: "recurso.modo",
      }),
      option("CONTRARRAZOES", "Contrarrazões", "CLASSIFICAR", {
        path: "recurso.modo",
      }),
    ],
  }),
  autoNode({
    key: "CLASSIFICAR",
    label: "Classificar recurso",
    boardColumn: COL,
    routes: [{ when: present("recurso.tipo"), to: "ROTEAR_ELABORACAO" }],
    fallback: "DEFINIR_TIPO",
  }),
  decisionNode({
    key: "DEFINIR_TIPO",
    label: "Tipo do recurso",
    boardColumn: COL,
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Qual o tipo do recurso?",
    options: RECURSO_TIPOS.map((tipo) =>
      option(tipo, TIPO_LABELS[tipo], "ROTEAR_ELABORACAO", {
        path: "recurso.tipo",
        ...(tipo === "OUTRO" && { otherPath: "recurso.tipoDescricao" }),
      }),
    ),
  }),
  autoNode({
    key: "ROTEAR_ELABORACAO",
    label: "Definir elaboração",
    boardColumn: COL,
    routes: [
      {
        when: { fact: "recurso.modo", equals: "CONTRARRAZOES" },
        to: "ELABORAR_CONTRARRAZOES",
      },
    ],
    fallback: "ELABORAR_RECURSO",
  }),
  taskNode({
    key: "ELABORAR_RECURSO",
    label: "Elaborar recurso",
    boardColumn: COL,
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "REVISAR_PECA",
  }),
  taskNode({
    key: "ELABORAR_CONTRARRAZOES",
    label: "Elaborar contrarrazões",
    boardColumn: COL,
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "REVISAR_PECA",
  }),
  decisionNode({
    key: "REVISAR_PECA",
    label: "Revisar peça recursal",
    boardColumn: COL,
    metadata: r("LEGAL_DOCUMENT_REVIEW", "PROCESSUAL"),
    question: "A peça está aprovada?",
    options: [
      option("APROVADA", "Aprovada", "PROTOCOLAR_PECA", {
        path: "recurso.revisao",
      }),
      option("AJUSTES", "Ajustes (descreva)", "ROTEAR_ELABORACAO", {
        path: "recurso.revisao",
        otherPath: "recurso.ajustes",
      }),
    ],
  }),
  taskNode({
    key: "PROTOCOLAR_PECA",
    label: "Protocolar peça recursal",
    boardColumn: COL,
    metadata: r("PROCESS_PROTOCOL", "EXECUTOR"),
    to: "PECA_PROTOCOLADA",
  }),
  endNode({
    key: "PECA_PROTOCOLADA",
    label: "Peça protocolada",
    boardColumn: COL,
    closeReason: "PROTOCOLADA",
  }),
  endNode({
    key: "RECURSO_DESISTIDO",
    label: "Desistência da peça",
    boardColumn: COL,
    closeReason: "DESISTIDO",
  }),
];

export const RECURSO_GRAPH = {
  initialNode: "ENTRADA",
  nodes: NODES,
  globalTransitions: [
    {
      key: "DESISTIR_RECURSO",
      on: "GLOBAL_ACTION",
      action: "DESISTIR_RECURSO",
      to: "RECURSO_DESISTIDO",
      when: present("$signal.payload.motivo"),
      context: [
        set("recurso.desistenciaMotivo", fact("$signal.payload.motivo")),
      ],
    },
  ],
} satisfies WorkflowGraph;

export const RECURSO_DEFINITION: WorkflowDefinitionInput = {
  key: DEFINITION_KEYS.RECURSO,
  version: TRABALHISTA_BUNDLE_VERSION,
  engineVersion: TRABALHISTA_ENGINE_VERSION,
  definition: RECURSO_GRAPH,
};
