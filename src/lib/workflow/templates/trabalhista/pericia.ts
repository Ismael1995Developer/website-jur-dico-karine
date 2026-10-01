/**
 * PERICIA v1 — uma perícia (subfluxo "dispara e segue": a raiz não muda de
 * fase e várias perícias coexistem, cada uma com seu `sequence`).
 *
 *   ENTRADA ─(pericia.designada)→ CLASSIFICAR
 *           └(determinada em audiência, ainda sem designação)→
 *             AGUARDANDO_DESIGNACAO ─PERICIA_DESIGNADA→ CLASSIFICAR
 *   CLASSIFICAR ─(tipo conhecido)→ PREPARAR_PERICIA ; senão DEFINIR_TIPO
 *   PREPARAR_PERICIA → QUESITOS → AGUARDAR_REALIZACAO → AGUARDAR_LAUDO
 *   → ANALISAR_LAUDO ─ACEITAR→ PERICIA_CONCLUIDA
 *                    └IMPUGNAR/ESCLARECIMENTOS→ MANIFESTAR_LAUDO
 *                      → AGUARDAR_DESFECHO ─LAUDO_JUNTADO→ ANALISAR_LAUDO (loop)
 *
 * Os tipos são dados do template (constants.ts), nunca regra da engine.
 */
import type { WorkflowDefinitionInput } from "../../definition/compile";
import type { WorkflowGraph, WorkflowNode } from "../../definition/schema";
import { responsibility as r } from "./capabilities";
import {
  DEFINITION_KEYS,
  PERICIA_TIPOS,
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
  optionalItem,
  set,
  taskNode,
  waitNode,
} from "./helpers";

const COL = SUBFLOW_BOARD_COLUMNS.pericia;

const TIPO_LABELS: Record<(typeof PERICIA_TIPOS)[number], string> = {
  MEDICA: "Médica",
  INSALUBRIDADE: "Insalubridade",
  PERICULOSIDADE: "Periculosidade",
  AMBIENTE_TRABALHO: "Ambiente de trabalho",
  OUTRA: "Outra (descreva)",
};

const NODES: WorkflowNode[] = [
  autoNode({
    key: "ENTRADA",
    label: "Entrada da perícia",
    boardColumn: COL,
    routes: [
      { when: { fact: "pericia.designada", equals: true }, to: "CLASSIFICAR" },
    ],
    fallback: "AGUARDANDO_DESIGNACAO",
  }),
  waitNode({
    key: "AGUARDANDO_DESIGNACAO",
    label: "Aguardando designação da perícia",
    boardColumn: COL,
    transitions: [
      {
        on: "JUDICIAL_EVENT",
        event: "PERICIA_DESIGNADA",
        to: "CLASSIFICAR",
        context: [
          set("pericia.designada", true),
          set("pericia.judicialEventId", fact("$signal.judicialEventId")),
          set("pericia.tipo", fact("$signal.payload.data.tipo")),
          set("pericia.dataHora", fact("$signal.payload.data.dataHora")),
          set("pericia.local", fact("$signal.payload.data.local")),
        ],
      },
    ],
  }),
  autoNode({
    key: "CLASSIFICAR",
    label: "Classificar perícia",
    boardColumn: COL,
    routes: [
      {
        when: { fact: "pericia.tipo", in: [...PERICIA_TIPOS] },
        to: "PREPARAR_PERICIA",
      },
    ],
    fallback: "DEFINIR_TIPO",
  }),
  decisionNode({
    key: "DEFINIR_TIPO",
    label: "Tipo da perícia",
    boardColumn: COL,
    metadata: r("PROCESS_MANAGE", "EXECUTOR"),
    question: "Qual o tipo da perícia?",
    options: PERICIA_TIPOS.map((tipo) =>
      option(tipo, TIPO_LABELS[tipo], "PREPARAR_PERICIA", {
        path: "pericia.tipo",
        ...(tipo === "OUTRA" && { otherPath: "pericia.tipoDescricao" }),
      }),
    ),
  }),
  taskNode({
    key: "PREPARAR_PERICIA",
    label: "Preparar perícia",
    boardColumn: COL,
    metadata: r("TASK_EXECUTE", "EXECUTOR"),
    checklist: [
      optionalItem("Orientar o cliente (data, local e o que levar)"),
      optionalItem("Reunir documentos e exames"),
      optionalItem("Avaliar indicação de assistente técnico"),
    ],
    to: "QUESITOS",
  }),
  taskNode({
    key: "QUESITOS",
    label: "Quesitos e assistente técnico",
    boardColumn: COL,
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDAR_REALIZACAO",
  }),
  waitNode({
    key: "AGUARDAR_REALIZACAO",
    label: "Aguardando a realização",
    boardColumn: COL,
    transitions: [
      {
        on: "DOMAIN_EVENT",
        event: "PERICIA_REALIZADA",
        to: "AGUARDAR_LAUDO",
      },
      { on: "JUDICIAL_EVENT", event: "LAUDO_JUNTADO", to: "ANALISAR_LAUDO" },
      {
        on: "JUDICIAL_EVENT",
        event: "PERICIA_REDESIGNADA",
        to: "AGUARDAR_REALIZACAO",
        context: [
          set("pericia.dataHora", fact("$signal.payload.data.dataHora")),
          set("pericia.local", fact("$signal.payload.data.local")),
        ],
      },
    ],
  }),
  waitNode({
    key: "AGUARDAR_LAUDO",
    label: "Aguardando o laudo",
    boardColumn: COL,
    transitions: [
      { on: "JUDICIAL_EVENT", event: "LAUDO_JUNTADO", to: "ANALISAR_LAUDO" },
    ],
  }),
  decisionNode({
    key: "ANALISAR_LAUDO",
    label: "Analisar laudo",
    boardColumn: COL,
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Como proceder diante do laudo?",
    options: [
      option("ACEITAR", "Aceitar", "PERICIA_CONCLUIDA", {
        path: "pericia.avaliacaoLaudo",
      }),
      option("IMPUGNAR", "Impugnar / manifestar", "MANIFESTAR_LAUDO", {
        path: "pericia.avaliacaoLaudo",
      }),
      option("ESCLARECIMENTOS", "Pedir esclarecimentos", "MANIFESTAR_LAUDO", {
        path: "pericia.avaliacaoLaudo",
      }),
    ],
  }),
  taskNode({
    key: "MANIFESTAR_LAUDO",
    label: "Manifestação sobre o laudo",
    boardColumn: COL,
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDAR_DESFECHO",
  }),
  waitNode({
    key: "AGUARDAR_DESFECHO",
    label: "Aguardando desfecho da perícia",
    boardColumn: COL,
    transitions: [
      // Laudo complementar / esclarecimentos juntados: nova análise.
      { on: "JUDICIAL_EVENT", event: "LAUDO_JUNTADO", to: "ANALISAR_LAUDO" },
      {
        on: "DOMAIN_EVENT",
        event: "PERICIA_ENCERRADA",
        to: "PERICIA_CONCLUIDA",
      },
    ],
  }),
  endNode({
    key: "PERICIA_CONCLUIDA",
    label: "Perícia concluída",
    boardColumn: COL,
    closeReason: "CONCLUIDA",
  }),
  endNode({
    key: "PERICIA_DISPENSADA",
    label: "Perícia dispensada",
    boardColumn: COL,
    closeReason: "DISPENSADA",
  }),
];

export const PERICIA_GRAPH = {
  initialNode: "ENTRADA",
  nodes: NODES,
  globalTransitions: [
    {
      key: "PERICIA_DISPENSADA",
      on: "DOMAIN_EVENT",
      event: "PERICIA_DISPENSADA",
      to: "PERICIA_DISPENSADA",
    },
  ],
} satisfies WorkflowGraph;

export const PERICIA_DEFINITION: WorkflowDefinitionInput = {
  key: DEFINITION_KEYS.PERICIA,
  version: TRABALHISTA_BUNDLE_VERSION,
  engineVersion: TRABALHISTA_ENGINE_VERSION,
  definition: PERICIA_GRAPH,
};
