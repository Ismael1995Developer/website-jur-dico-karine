/**
 * AUDIENCIA v1 — uma audiência (subfluxo "dispara e segue" da raiz; várias
 * podem correr em paralelo). A Hearing do módulo Audiências é a fonte de
 * verdade da data/local; aqui fica o trabalho: preparar, acompanhar e
 * registrar o resultado.
 *
 *   ENTRADA ─(sem hearingId)→ REGISTRAR_AUDIENCIA (CREATE_HEARING) ─┐
 *           └(hearingId: já cadastrada no módulo)────────────────────┤
 *   ROTEAR_PREPARO → PREPARAR_AUDIENCIA_INSTRUCAO (UNA/INSTRUCAO)
 *                  → PREPARAR_AUDIENCIA (demais)
 *   → AGUARDAR_AUDIENCIA → RESULTADO_AUDIENCIA → END (closeReason = resultado)
 *
 * O closeReason vira o `outcome` do SUBFLOW_ENDED automático na raiz
 * (PERICIA ⇒ a raiz dispara perícia; INSTRUCAO_ENCERRADA ⇒ contexto).
 * ACORDO não move a raiz: só o módulo Acordos (ACORDO_REGISTRADO) faz isso.
 */
import type { WorkflowDefinitionInput } from "../../definition/compile";
import type { WorkflowGraph, WorkflowNode } from "../../definition/schema";
import { responsibility as r } from "./capabilities";
import {
  AUDIENCIA_RESULTADOS,
  AUDIENCIA_TIPOS_COM_INSTRUCAO,
  DEFINITION_KEYS,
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
  present,
  reminder,
  set,
  taskNode,
  waitNode,
} from "./helpers";

const COL = SUBFLOW_BOARD_COLUMNS.audiencia;

const PREPARO_BASICO = [
  optionalItem("Avisar o cliente (data, horário e local)"),
  optionalItem("Conferir modalidade, local ou link"),
  optionalItem("Preparar documentos"),
  optionalItem("Avaliar possibilidade de acordo"),
];

const RESULTADO_LABELS: Record<(typeof AUDIENCIA_RESULTADOS)[number], string> =
  {
    ACORDO: "Acordo",
    INSTRUCAO_ENCERRADA: "Instrução encerrada",
    NOVA_AUDIENCIA: "Nova audiência designada",
    PERICIA: "Perícia determinada",
    PROSSEGUIMENTO: "Prosseguimento",
    OUTRO: "Outro (descreva)",
  };

/** Lembretes operacionais de fim (não são prazo). */
const LEMBRETE_DO_RESULTADO: Partial<
  Record<(typeof AUDIENCIA_RESULTADOS)[number], string>
> = {
  ACORDO: "Registrar o acordo e as parcelas no módulo Acordos",
  NOVA_AUDIENCIA: "Registrar a nova audiência designada",
};

const endOf = (resultado: string) => `FIM_${resultado}`;

const NODES: WorkflowNode[] = [
  autoNode({
    key: "ENTRADA",
    label: "Entrada da audiência",
    boardColumn: COL,
    routes: [{ when: present("audiencia.hearingId"), to: "ROTEAR_PREPARO" }],
    fallback: "REGISTRAR_AUDIENCIA",
  }),
  autoNode({
    key: "REGISTRAR_AUDIENCIA",
    label: "Registrar audiência",
    boardColumn: COL,
    onEnter: [
      {
        kind: "CREATE_HEARING",
        key: "audiencia",
        params: {
          date: fact("audiencia.dataHora"),
          type: fact("audiencia.tipo"),
          location: fact("audiencia.local"),
          modality: fact("audiencia.modalidade"),
          link: fact("audiencia.link"),
          judicialEventId: fact("audiencia.judicialEventId"),
        },
      },
    ],
    routes: [],
    fallback: "ROTEAR_PREPARO",
  }),
  autoNode({
    key: "ROTEAR_PREPARO",
    label: "Definir preparo",
    boardColumn: COL,
    routes: [
      {
        when: {
          fact: "audiencia.tipo",
          in: [...AUDIENCIA_TIPOS_COM_INSTRUCAO],
        },
        to: "PREPARAR_AUDIENCIA_INSTRUCAO",
      },
    ],
    fallback: "PREPARAR_AUDIENCIA",
  }),
  taskNode({
    key: "PREPARAR_AUDIENCIA",
    label: "Preparar audiência",
    boardColumn: COL,
    metadata: r("HEARING_MANAGE", "EXECUTOR"),
    checklist: PREPARO_BASICO,
    to: "AGUARDAR_AUDIENCIA",
  }),
  taskNode({
    key: "PREPARAR_AUDIENCIA_INSTRUCAO",
    label: "Preparar audiência de instrução",
    boardColumn: COL,
    metadata: r("HEARING_MANAGE", "EXECUTOR"),
    checklist: [
      ...PREPARO_BASICO,
      optionalItem("Testemunhas (confirmar e orientar)"),
      optionalItem("Provas a produzir"),
    ],
    to: "AGUARDAR_AUDIENCIA",
  }),
  waitNode({
    key: "AGUARDAR_AUDIENCIA",
    label: "Aguardando a audiência",
    boardColumn: COL,
    transitions: [
      {
        on: "DOMAIN_EVENT",
        event: "AUDIENCIA_REALIZADA",
        to: "RESULTADO_AUDIENCIA",
      },
      {
        on: "DOMAIN_EVENT",
        event: "AUDIENCIA_REDESIGNADA",
        to: "AGUARDAR_AUDIENCIA",
        context: [set("audiencia.dataHora", fact("$signal.payload.dataHora"))],
        effects: [
          reminder(
            "avisar-cliente",
            "Avisar o cliente da nova data da audiência",
          ),
        ],
      },
    ],
  }),
  decisionNode({
    key: "RESULTADO_AUDIENCIA",
    label: "Resultado da audiência",
    boardColumn: COL,
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Qual foi o resultado da audiência?",
    options: AUDIENCIA_RESULTADOS.map((resultado) =>
      option(resultado, RESULTADO_LABELS[resultado], endOf(resultado), {
        path: "audiencia.resultado",
        ...(resultado === "OUTRO" && {
          otherPath: "audiencia.resultadoObservacao",
        }),
      }),
    ),
  }),
  ...AUDIENCIA_RESULTADOS.map((resultado) => {
    const lembrete = LEMBRETE_DO_RESULTADO[resultado];
    return endNode({
      key: endOf(resultado),
      label: `Audiência: ${RESULTADO_LABELS[resultado].toLowerCase()}`,
      boardColumn: COL,
      closeReason: resultado,
      ...(lembrete && {
        onEnter: [reminder("pos-audiencia", lembrete)],
      }),
    });
  }),
  endNode({
    key: "AUDIENCIA_CANCELADA",
    label: "Audiência cancelada",
    boardColumn: COL,
    closeReason: "CANCELADA",
  }),
];

export const AUDIENCIA_GRAPH = {
  initialNode: "ENTRADA",
  nodes: NODES,
  globalTransitions: [
    // Cancelada no módulo em qualquer ponto (tarefa aberta vira SUPERSEDED).
    {
      key: "AUDIENCIA_CANCELADA",
      on: "DOMAIN_EVENT",
      event: "AUDIENCIA_CANCELADA",
      to: "AUDIENCIA_CANCELADA",
    },
  ],
} satisfies WorkflowGraph;

export const AUDIENCIA_DEFINITION: WorkflowDefinitionInput = {
  key: DEFINITION_KEYS.AUDIENCIA,
  version: TRABALHISTA_BUNDLE_VERSION,
  engineVersion: TRABALHISTA_ENGINE_VERSION,
  definition: AUDIENCIA_GRAPH,
};
