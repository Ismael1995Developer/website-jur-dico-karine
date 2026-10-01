/**
 * TRABALHISTA v1 — o CASO raiz. Representa as grandes fases; incidentes que
 * se repetem ou correm em paralelo (audiência, perícia, peça recursal) são
 * subfluxos "dispara e segue" com contexto explícito (subflow.context).
 *
 *   ENTRADA → ANALISE_VIABILIDADE ─NAO_SEGUIR→ NAO_SEGUIU
 *     └SEGUIR→ DOCUMENTOS_INICIAIS → CONTRATACAO → ELABORAR_INICIAL
 *       ⇄ REVISAR_INICIAL (AJUSTES) → PROTOCOLAR_INICIAL → FASE_CONHECIMENTO
 *   FASE_CONHECIMENTO (hub): audiência/perícia ⇒ subfluxo; SENTENCA →
 *     RESULTADO_SENTENCA → DECIDIR_RECURSO ─RECORRER→ FASE_RECURSAL (+peça)
 *                                          └NAO_RECORRER→ AGUARDANDO_TRANSITO
 *   FASE_RECURSAL (hub, julgamento fica AQUI): DECISAO_RECURSAL →
 *     RESULTADO_RECURSAL → DECIDIR_NOVO_RECURSO (loop)
 *   TRANSITO_JULGADO → DESTINO_POS_TRANSITO (decisão humana, nunca automática)
 *     → LIQUIDAÇÃO (cálculos ⇄ manifestação → homologação) → EXECUÇÃO
 *     (providência ⇄ ato executivo, pagamento → crédito satisfeito?) → END
 *   Acordo (global): → AGUARDANDO_QUITACAO → quitado ⇒ END;
 *     descumprido ⇒ DECIDIR_PROVIDENCIA_ACORDO (nunca execução direta).
 *
 * Tarefas que dependem de operação de domínio só concluem por ela (Rodada
 * 4): CONTRATACAO pela assinatura do contrato; PROTOCOLAR_INICIAL pelo
 * protocolo — o TASK_COMPLETED traz os dados no payload.
 */
import type { WorkflowDefinitionInput } from "../../definition/compile";
import type {
  GlobalTransitionDef,
  WorkflowGraph,
  WorkflowNode,
  WorkflowTransitionDef,
} from "../../definition/schema";
import type { ValueExpr } from "../../definition/types";
import { responsibility as r } from "./capabilities";
import {
  DEFINITION_KEYS,
  ENTRADA_FASES,
  PROCESS_STATUS_ON_CLOSE,
  SUBFLOW_KEYS,
  TRABALHISTA_BUNDLE_VERSION,
  TRABALHISTA_ENGINE_VERSION,
  type RootBoardColumn,
  type RootCloseReason,
} from "./constants";
import {
  autoNode,
  decisionNode,
  endNode,
  fact,
  option,
  optionalItem,
  present,
  processStatus,
  reminder,
  set,
  spawn,
  taskNode,
  waitNode,
} from "./helpers";

// ---------------------------------------------------------------------------
// Subfluxos disparados pela raiz (contexto EXPLÍCITO — nada mais passa)
// ---------------------------------------------------------------------------

const audienciaDesignada = spawn(
  "audiencia",
  DEFINITION_KEYS.AUDIENCIA,
  SUBFLOW_KEYS.AUDIENCIA,
  [
    set("audiencia.origem", "EVENTO_JUDICIAL"),
    set("audiencia.judicialEventId", fact("$signal.judicialEventId")),
    set("audiencia.dataHora", fact("$signal.payload.data.dataHora")),
    set("audiencia.tipo", fact("$signal.payload.data.tipo")),
    set("audiencia.local", fact("$signal.payload.data.local")),
    set("audiencia.modalidade", fact("$signal.payload.data.modalidade")),
    set("audiencia.link", fact("$signal.payload.data.link")),
  ],
);

/** Audiência cadastrada no módulo (a Hearing já existe). */
const audienciaAgendada = spawn(
  "audiencia",
  DEFINITION_KEYS.AUDIENCIA,
  SUBFLOW_KEYS.AUDIENCIA,
  [
    set("audiencia.origem", "MODULO_AUDIENCIAS"),
    set("audiencia.hearingId", fact("$signal.payload.hearingId")),
    set("audiencia.tipo", fact("$signal.payload.tipo")),
    set("audiencia.dataHora", fact("$signal.payload.dataHora")),
  ],
);

const periciaDesignada = spawn(
  "pericia",
  DEFINITION_KEYS.PERICIA,
  SUBFLOW_KEYS.PERICIA,
  [
    set("pericia.origem", "EVENTO_JUDICIAL"),
    set("pericia.designada", true),
    set("pericia.judicialEventId", fact("$signal.judicialEventId")),
    set("pericia.tipo", fact("$signal.payload.data.tipo")),
    set("pericia.dataHora", fact("$signal.payload.data.dataHora")),
    set("pericia.local", fact("$signal.payload.data.local")),
  ],
);

/** Perícia determinada em audiência: nasce aguardando a designação. */
const periciaPorAudiencia = spawn(
  "pericia",
  DEFINITION_KEYS.PERICIA,
  SUBFLOW_KEYS.PERICIA,
  [
    set("pericia.origem", "AUDIENCIA"),
    set("pericia.audienciaInstanceId", fact("$signal.childInstanceId")),
  ],
);

const recurso = (origem: string, modo: ValueExpr, tipoPath: string) =>
  spawn("recurso", DEFINITION_KEYS.RECURSO, SUBFLOW_KEYS.RECURSO, [
    set("recurso.origem", origem),
    set("recurso.modo", modo),
    set("recurso.tipo", fact(tipoPath)),
  ]);

const contrarrazoes = spawn(
  "recurso",
  DEFINITION_KEYS.RECURSO,
  SUBFLOW_KEYS.RECURSO,
  [
    set("recurso.origem", "RECURSO_PARTE_CONTRARIA"),
    set("recurso.modo", "CONTRARRAZOES"),
    set("recurso.tipo", fact("$signal.payload.data.tipo")),
    set("recurso.judicialEventId", fact("$signal.judicialEventId")),
  ],
);

/** Incidentes que o hub recebe sem sair da fase (auto-transição + spawn). */
const incidentes = (hub: string): WorkflowTransitionDef[] => [
  {
    on: "JUDICIAL_EVENT",
    event: "AUDIENCIA_DESIGNADA",
    to: hub,
    effects: [audienciaDesignada],
  },
  {
    on: "DOMAIN_EVENT",
    event: "AUDIENCIA_AGENDADA",
    to: hub,
    effects: [audienciaAgendada],
  },
  {
    on: "JUDICIAL_EVENT",
    event: "PERICIA_DESIGNADA",
    to: hub,
    effects: [periciaDesignada],
  },
];

const lembreteAcordo = reminder(
  "conferir-acordo",
  "Conferir o acordo e as parcelas no módulo Acordos",
);

// ---------------------------------------------------------------------------
// Nós
// ---------------------------------------------------------------------------

const ENTRADA_DESTINO: Record<(typeof ENTRADA_FASES)[number], string> = {
  CONHECIMENTO: "FASE_CONHECIMENTO",
  RECURSAL: "FASE_RECURSAL",
  LIQUIDACAO: "AGUARDANDO_HOMOLOGACAO",
  EXECUCAO: "AGUARDANDO_EXECUCAO",
  ACORDO: "AGUARDANDO_QUITACAO",
};

const RESULTADO = [
  ["FAVORAVEL", "Favorável"],
  ["PARCIALMENTE_FAVORAVEL", "Parcialmente favorável"],
  ["DESFAVORAVEL", "Desfavorável"],
] as const;

const END_LABELS: Record<RootCloseReason, [key: string, label: string]> = {
  NAO_SEGUIR: ["NAO_SEGUIU", "Não seguiu"],
  ACORDO_QUITADO: ["ENCERRADO_ACORDO", "Encerrado — acordo quitado"],
  GANHO_PAGO: ["ENCERRADO_GANHO_PAGO", "Encerrado — crédito recebido"],
  IMPROCEDENTE_DEFINITIVO: [
    "ENCERRADO_IMPROCEDENTE",
    "Encerrado — improcedente",
  ],
  DESISTENCIA: ["ENCERRADO_DESISTENCIA", "Encerrado — desistência"],
  ARQUIVAMENTO: ["ENCERRADO_ARQUIVAMENTO", "Encerrado — arquivamento"],
  PRESCRICAO: ["ENCERRADO_PRESCRICAO", "Encerrado — prescrição"],
  OUTRO: ["ENCERRADO_OUTRO", "Encerrado — outro motivo"],
};

const ENDS: WorkflowNode[] = (
  Object.entries(END_LABELS) as [RootCloseReason, [string, string]][]
).map(([closeReason, [key, label]]) => {
  const status = PROCESS_STATUS_ON_CLOSE[closeReason];
  return endNode({
    key,
    label,
    boardColumn: "ENCERRADO",
    closeReason,
    ...(status && { onEnter: [processStatus(status)] }),
  });
});

const endKey = (reason: RootCloseReason) => END_LABELS[reason][0];

const NODES: WorkflowNode[] = [
  autoNode({
    key: "ENTRADA",
    label: "Entrada do caso",
    boardColumn: "ANALISE",
    // Processo já existente/migração entra direto na fase informada.
    routes: ENTRADA_FASES.map((fase) => ({
      when: { fact: "entrada.fase", equals: fase },
      to: ENTRADA_DESTINO[fase],
      ...(fase === "ACORDO" && {
        context: [
          set("acordo.faseOrigem", "ENTRADA"),
          set("acordo.nodeOrigem", "ENTRADA"),
        ],
      }),
    })),
    fallback: "ANALISE_VIABILIDADE",
  }),

  // ---- Análise e contratação -------------------------------------------
  decisionNode({
    key: "ANALISE_VIABILIDADE",
    label: "Análise do caso",
    boardColumn: "ANALISE",
    metadata: r("CASE_DECIDE", "TITULAR"),
    question: "O escritório vai seguir com esta demanda?",
    options: [
      option("SEGUIR", "Seguir", "DOCUMENTOS_INICIAIS", {
        path: "analise.decisao",
        context: [
          set("analise.observacao", fact("$signal.payload.observacao")),
        ],
      }),
      option("NAO_SEGUIR", "Não seguir (informe o motivo)", "NAO_SEGUIU", {
        path: "analise.decisao",
        otherPath: "analise.motivo",
      }),
    ],
  }),
  taskNode({
    key: "DOCUMENTOS_INICIAIS",
    label: "Documentos iniciais",
    boardColumn: "CONTRATACAO",
    metadata: r("TASK_EXECUTE", "EXECUTOR"),
    // Recomendados: mostram pendência, nunca bloqueiam o avanço.
    checklist: [
      optionalItem("CTPS / Carteira de Trabalho"),
      optionalItem("Documento de identificação (CNH ou RG/CPF)"),
      optionalItem("Dados cadastrais completos"),
    ],
    to: "CONTRATACAO",
  }),
  taskNode({
    key: "CONTRATACAO",
    label: "Contratação",
    boardColumn: "CONTRATACAO",
    metadata: r("CONTRACT_SIGN", "TITULAR"),
    checklist: [
      optionalItem("Contrato de honorários"),
      optionalItem("Procuração"),
      optionalItem("Declaração de hipossuficiência"),
    ],
    to: "ELABORAR_INICIAL",
    // Concluída pela confirmação da assinatura (Rodada 4), que cria o
    // Process pré-protocolo e manda estes dados no payload.
    context: [
      set("contratacao.contractId", fact("$signal.payload.contractId")),
      set("contratacao.processId", fact("$signal.payload.processId")),
      set("contratacao.procuracao", fact("$signal.payload.procuracao")),
      set(
        "contratacao.hipossuficiencia",
        fact("$signal.payload.hipossuficiencia"),
      ),
    ],
    effects: [
      reminder(
        "conferir-honorarios",
        "Conferir a configuração de honorários do processo",
      ),
    ],
  }),

  // ---- Pré-processo ------------------------------------------------------
  taskNode({
    key: "ELABORAR_INICIAL",
    label: "Elaborar petição inicial",
    boardColumn: "PRE_PROCESSO",
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "REVISAR_INICIAL",
  }),
  decisionNode({
    key: "REVISAR_INICIAL",
    label: "Revisar petição inicial",
    boardColumn: "PRE_PROCESSO",
    metadata: r("LEGAL_DOCUMENT_REVIEW", "PROCESSUAL"),
    question: "A petição inicial está aprovada?",
    options: [
      option("APROVADA", "Aprovada", "PROTOCOLAR_INICIAL", {
        path: "revisaoInicial.resultado",
      }),
      option("AJUSTES", "Ajustes (descreva)", "ELABORAR_INICIAL", {
        path: "revisaoInicial.resultado",
        otherPath: "revisaoInicial.ajustes",
      }),
    ],
  }),
  taskNode({
    key: "PROTOCOLAR_INICIAL",
    label: "Protocolar petição inicial",
    boardColumn: "PRE_PROCESSO",
    metadata: r("PROCESS_PROTOCOL", "EXECUTOR"),
    to: "FASE_CONHECIMENTO",
    // CNJ, vara, partes e valor ficam no Process (fonte de verdade).
    context: [
      set("processo.rito", fact("$signal.payload.rito")),
      set("processo.segredoJustica", fact("$signal.payload.segredoJustica")),
    ],
  }),

  // ---- Conhecimento ------------------------------------------------------
  waitNode({
    key: "FASE_CONHECIMENTO",
    label: "Fase de conhecimento",
    boardColumn: "EM_ANDAMENTO",
    transitions: [
      ...incidentes("FASE_CONHECIMENTO"),
      { on: "JUDICIAL_EVENT", event: "SENTENCA", to: "RESULTADO_SENTENCA" },
    ],
  }),
  decisionNode({
    key: "RESULTADO_SENTENCA",
    label: "Resultado da sentença",
    boardColumn: "EM_ANDAMENTO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Qual foi o resultado da sentença para o cliente?",
    options: RESULTADO.map(([key, label]) =>
      option(key, label, "DECIDIR_RECURSO", { path: "sentenca.resultado" }),
    ),
  }),
  decisionNode({
    key: "DECIDIR_RECURSO",
    label: "Recorrer da sentença?",
    boardColumn: "EM_ANDAMENTO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "O escritório vai recorrer da sentença?",
    options: [
      option("RECORRER", "Recorrer", "FASE_RECURSAL", {
        path: "sentenca.recurso",
        effects: [recurso("SENTENCA", "INTERPOSTO", "$signal.payload.tipo")],
      }),
      option("NAO_RECORRER", "Não recorrer", "AGUARDANDO_TRANSITO", {
        path: "sentenca.recurso",
      }),
    ],
  }),

  // ---- Recursal (o julgamento fica na raiz) ------------------------------
  waitNode({
    key: "FASE_RECURSAL",
    label: "Fase recursal",
    boardColumn: "RECURSAL",
    transitions: [
      {
        on: "JUDICIAL_EVENT",
        event: "DECISAO_RECURSAL",
        to: "RESULTADO_RECURSAL",
      },
      {
        on: "JUDICIAL_EVENT",
        event: "TRANSITO_JULGADO",
        to: "DESTINO_POS_TRANSITO",
      },
      {
        on: "JUDICIAL_EVENT",
        event: "RECURSO_PARTE_CONTRARIA",
        to: "FASE_RECURSAL",
        effects: [contrarrazoes],
      },
    ],
  }),
  decisionNode({
    key: "RESULTADO_RECURSAL",
    label: "Resultado do julgamento",
    boardColumn: "RECURSAL",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Qual foi o resultado do julgamento para o cliente?",
    options: RESULTADO.map(([key, label]) =>
      option(key, label, "DECIDIR_NOVO_RECURSO", {
        path: "recursal.ultimoResultado",
      }),
    ),
  }),
  decisionNode({
    key: "DECIDIR_NOVO_RECURSO",
    label: "Recorrer novamente?",
    boardColumn: "RECURSAL",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "O escritório vai recorrer desta decisão?",
    options: [
      option("RECORRER", "Recorrer", "FASE_RECURSAL", {
        effects: [
          recurso("DECISAO_RECURSAL", "INTERPOSTO", "$signal.payload.tipo"),
        ],
      }),
      option("NAO_RECORRER", "Não recorrer", "AGUARDANDO_TRANSITO"),
    ],
  }),
  waitNode({
    key: "AGUARDANDO_TRANSITO",
    label: "Aguardando trânsito em julgado",
    boardColumn: "EM_ANDAMENTO",
    transitions: [
      {
        on: "JUDICIAL_EVENT",
        event: "TRANSITO_JULGADO",
        to: "DESTINO_POS_TRANSITO",
      },
      {
        on: "JUDICIAL_EVENT",
        event: "RECURSO_PARTE_CONTRARIA",
        to: "FASE_RECURSAL",
        effects: [contrarrazoes],
      },
    ],
  }),
  decisionNode({
    key: "DESTINO_POS_TRANSITO",
    label: "Destino após o trânsito",
    boardColumn: "EM_ANDAMENTO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    // VALIDAÇÃO JURÍDICA NECESSÁRIA: nunca decidido automaticamente pelo
    // resultado da sentença — o advogado escolhe.
    question: "Qual o próximo passo após o trânsito em julgado?",
    options: [
      option("LIQUIDAR", "Liquidar", "CALCULOS_LIQUIDACAO", {
        path: "transito.destino",
      }),
      option("EXECUTAR", "Executar (valor já definido)", "INICIO_EXECUCAO", {
        path: "transito.destino",
      }),
      option(
        "IMPROCEDENTE",
        "Improcedente — encerrar",
        endKey("IMPROCEDENTE_DEFINITIVO"),
        {
          path: "transito.destino",
        },
      ),
      option(
        "SEM_VALORES",
        "Sem valores a receber (descreva)",
        endKey("OUTRO"),
        {
          path: "transito.destino",
          otherPath: "transito.observacao",
        },
      ),
    ],
  }),

  // ---- Liquidação -------------------------------------------------------
  taskNode({
    key: "CALCULOS_LIQUIDACAO",
    label: "Elaborar/conferir cálculos",
    boardColumn: "LIQUIDACAO",
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDANDO_HOMOLOGACAO",
  }),
  waitNode({
    key: "AGUARDANDO_HOMOLOGACAO",
    label: "Acompanhar homologação dos cálculos",
    boardColumn: "LIQUIDACAO",
    transitions: [
      {
        on: "JUDICIAL_EVENT",
        event: "INTIMACAO_CALCULOS",
        to: "MANIFESTAR_CALCULOS",
      },
      {
        on: "JUDICIAL_EVENT",
        event: "HOMOLOGACAO_CALCULOS",
        to: "INICIO_EXECUCAO",
      },
      ...incidentes("AGUARDANDO_HOMOLOGACAO"),
    ],
  }),
  taskNode({
    key: "MANIFESTAR_CALCULOS",
    label: "Manifestação sobre cálculos",
    boardColumn: "LIQUIDACAO",
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDANDO_HOMOLOGACAO",
  }),

  // ---- Execução ---------------------------------------------------------
  decisionNode({
    key: "INICIO_EXECUCAO",
    label: "Houve pagamento/cumprimento?",
    boardColumn: "EXECUCAO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Houve pagamento ou cumprimento espontâneo?",
    options: [
      option("PAGO", "Sim", "CONFERIR_PAGAMENTO", { path: "execucao.inicio" }),
      option("NAO_PAGO", "Não", "PROVIDENCIAS_EXECUTIVAS", {
        path: "execucao.inicio",
      }),
    ],
  }),
  taskNode({
    key: "PROVIDENCIAS_EXECUTIVAS",
    label: "Providências executivas",
    boardColumn: "EXECUCAO",
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDANDO_EXECUCAO",
  }),
  waitNode({
    key: "AGUARDANDO_EXECUCAO",
    label: "Acompanhar execução",
    boardColumn: "EXECUCAO",
    transitions: [
      { on: "JUDICIAL_EVENT", event: "PAGAMENTO", to: "CONFERIR_PAGAMENTO" },
      {
        on: "JUDICIAL_EVENT",
        event: "ATO_EXECUTIVO",
        to: "AVALIAR_ATO_EXECUTIVO",
      },
      {
        on: "JUDICIAL_EVENT",
        event: "IMPUGNACAO_EXECUCAO",
        to: "MANIFESTAR_EXECUCAO",
      },
      ...incidentes("AGUARDANDO_EXECUCAO"),
    ],
  }),
  decisionNode({
    key: "AVALIAR_ATO_EXECUTIVO",
    label: "Avaliar resultado da medida",
    boardColumn: "EXECUCAO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "Qual o próximo passo diante do resultado da medida?",
    options: [
      option("NOVA_PROVIDENCIA", "Nova providência", "PROVIDENCIAS_EXECUTIVAS"),
      option("AGUARDAR", "Aguardar", "AGUARDANDO_EXECUCAO"),
      option("PAGAMENTO", "Houve pagamento", "CONFERIR_PAGAMENTO"),
    ],
  }),
  taskNode({
    key: "MANIFESTAR_EXECUCAO",
    label: "Manifestação na execução",
    boardColumn: "EXECUCAO",
    metadata: r("LEGAL_DOCUMENT_DRAFT", "EXECUTOR"),
    to: "AGUARDANDO_EXECUCAO",
  }),
  taskNode({
    key: "CONFERIR_PAGAMENTO",
    label: "Conferir pagamento e repasse",
    boardColumn: "EXECUCAO",
    metadata: r("TASK_EXECUTE", "TITULAR"),
    checklist: [
      optionalItem("Conferir o valor recebido"),
      optionalItem("Levantamento / alvará"),
      optionalItem("Repasse ao cliente"),
      optionalItem("Honorários"),
    ],
    to: "CREDITO_SATISFEITO",
  }),
  decisionNode({
    key: "CREDITO_SATISFEITO",
    label: "Crédito integralmente satisfeito?",
    boardColumn: "EXECUCAO",
    metadata: r("PROCESS_MANAGE", "PROCESSUAL"),
    question: "O crédito foi integralmente satisfeito?",
    options: [
      option("SIM", "Sim", endKey("GANHO_PAGO")),
      option("PARCIAL", "Parcialmente", "AGUARDANDO_EXECUCAO"),
    ],
  }),

  // ---- Acordo -----------------------------------------------------------
  waitNode({
    key: "AGUARDANDO_QUITACAO",
    label: "Acordo: aguardando quitação",
    boardColumn: "ACORDO",
    transitions: [
      {
        on: "DOMAIN_EVENT",
        event: "ACORDO_QUITADO",
        to: endKey("ACORDO_QUITADO"),
      },
      {
        on: "DOMAIN_EVENT",
        event: "ACORDO_DESCUMPRIDO",
        to: "DECIDIR_PROVIDENCIA_ACORDO",
      },
      // Novo acordo/homologação sobre o mesmo caso: só atualiza o contexto.
      {
        on: "DOMAIN_EVENT",
        event: "ACORDO_REGISTRADO",
        to: "AGUARDANDO_QUITACAO",
        context: [
          set("acordo.agreementId", fact("$signal.payload.agreementId")),
        ],
      },
      {
        on: "JUDICIAL_EVENT",
        event: "ACORDO_HOMOLOGADO",
        to: "AGUARDANDO_QUITACAO",
        context: [set("acordo.homologado", true)],
      },
    ],
  }),
  decisionNode({
    key: "DECIDIR_PROVIDENCIA_ACORDO",
    label: "Acordo descumprido: providência",
    boardColumn: "ACORDO",
    metadata: r("AGREEMENT_MANAGE", "PROCESSUAL"),
    // `acordo.faseOrigem`/`acordo.nodeOrigem` orientam a escolha na tela.
    question: "O acordo foi descumprido. Qual providência seguir?",
    options: [
      option(
        "RETOMAR_ELABORACAO",
        "Retomar a elaboração da inicial",
        "ELABORAR_INICIAL",
        {
          path: "acordo.providencia",
        },
      ),
      option(
        "RETOMAR_CONHECIMENTO",
        "Retomar a fase de conhecimento",
        "FASE_CONHECIMENTO",
        {
          path: "acordo.providencia",
        },
      ),
      option(
        "EXECUTAR_ACORDO",
        "Executar o acordo",
        "PROVIDENCIAS_EXECUTIVAS",
        {
          path: "acordo.providencia",
        },
      ),
      // Sem destino "mágico": volta a acompanhar o acordo, com o motivo
      // registrado; mover o caso depois é MANUAL_OVERRIDE (auditável).
      option("OUTRA", "Outra providência (descreva)", "AGUARDANDO_QUITACAO", {
        path: "acordo.providencia",
        otherPath: "acordo.providenciaObservacao",
        effects: [
          reminder(
            "definir-providencia",
            "Definir a providência do acordo descumprido",
          ),
        ],
      }),
    ],
  }),

  ...ENDS,
];

// ---------------------------------------------------------------------------
// Transições globais
// ---------------------------------------------------------------------------

/** Nós em que o caso pode repousar numa coluna (sem AUTO/END). */
const nodesIn = (...columns: RootBoardColumn[]): string[] =>
  NODES.filter(
    (node) =>
      node.type !== "AUTO" &&
      node.type !== "END" &&
      columns.includes(node.boardColumn as RootBoardColumn),
  ).map((node) => node.key);

const POS_CONTRATO: RootBoardColumn[] = [
  "PRE_PROCESSO",
  "EM_ANDAMENTO",
  "RECURSAL",
  "LIQUIDACAO",
  "EXECUCAO",
];
const POS_PROTOCOLO = POS_CONTRATO.slice(1);

/** Acordo guarda de onde veio (fase = coluna; nó = `$node.key` da origem). */
const origemDoAcordo = (column: RootBoardColumn) => [
  set("acordo.faseOrigem", column),
  set("acordo.nodeOrigem", fact("$node.key")),
];

const motivoObrigatorio = present("$signal.payload.motivo");
const registraMotivo = set(
  "encerramento.motivo",
  fact("$signal.payload.motivo"),
);

const encerrar = (
  action: string,
  reason: RootCloseReason,
  from?: string[],
): GlobalTransitionDef => ({
  key: action,
  on: "GLOBAL_ACTION",
  action,
  ...(from && { from }),
  to: endKey(reason),
  // Encerrar vale também com o caso suspenso.
  allowWhenPaused: true,
  when: motivoObrigatorio,
  context: [registraMotivo],
});

const iniciarRecurso = (key: string, from: string[], to: string) => ({
  key,
  on: "GLOBAL_ACTION" as const,
  action: "INICIAR_RECURSO",
  from,
  to,
  effects: [
    recurso("MANUAL", fact("$signal.payload.modo"), "$signal.payload.tipo"),
  ],
});

const GLOBALS: GlobalTransitionDef[] = [
  // Acordo registrado no módulo Acordos (fonte de verdade), por fase.
  ...POS_CONTRATO.map((column) => ({
    key: `ACORDO_${column}`,
    on: "DOMAIN_EVENT" as const,
    event: "ACORDO_REGISTRADO",
    from: nodesIn(column),
    to: "AGUARDANDO_QUITACAO",
    context: [
      ...origemDoAcordo(column),
      set("acordo.agreementId", fact("$signal.payload.agreementId")),
    ],
    effects: [lembreteAcordo],
  })),
  // Renegociação após descumprimento: preserva a origem original.
  {
    key: "ACORDO_RENEGOCIADO",
    on: "DOMAIN_EVENT",
    event: "ACORDO_REGISTRADO",
    from: ["DECIDIR_PROVIDENCIA_ACORDO"],
    to: "AGUARDANDO_QUITACAO",
    context: [set("acordo.agreementId", fact("$signal.payload.agreementId"))],
    effects: [lembreteAcordo],
  },
  // Homologação judicial de acordo (só depois do protocolo).
  ...POS_PROTOCOLO.map((column) => ({
    key: `ACORDO_HOMOLOGADO_${column}`,
    on: "JUDICIAL_EVENT" as const,
    event: "ACORDO_HOMOLOGADO",
    from: nodesIn(column),
    to: "AGUARDANDO_QUITACAO",
    context: [...origemDoAcordo(column), set("acordo.homologado", true)],
    effects: [lembreteAcordo],
  })),

  // Encerramentos manuais (motivo obrigatório).
  {
    ...encerrar("DESISTENCIA", "DESISTENCIA"),
    context: [
      registraMotivo,
      set("encerramento.origem", fact("$signal.payload.origem")),
    ],
  },
  encerrar(
    "ENCERRAR_ARQUIVAMENTO",
    "ARQUIVAMENTO",
    nodesIn(...POS_PROTOCOLO, "ACORDO"),
  ),
  encerrar(
    "ENCERRAR_PRESCRICAO",
    "PRESCRICAO",
    nodesIn(...POS_PROTOCOLO, "ACORDO"),
  ),
  encerrar("ENCERRAR_OUTRO", "OUTRO"),

  // Suspensão do caso (congela a árvore inteira no runtime).
  {
    key: "SUSPENDER",
    on: "GLOBAL_ACTION",
    action: "SUSPENDER",
    lifecycle: "SUSPEND",
    when: motivoObrigatorio,
    context: [set("suspensao.motivo", fact("$signal.payload.motivo"))],
  },
  {
    key: "RETOMAR",
    on: "GLOBAL_ACTION",
    action: "RETOMAR",
    lifecycle: "RESUME",
  },

  // Nova peça recursal fora do fluxo sentença → recurso.
  iniciarRecurso(
    "RECURSO_EM_RECURSAL",
    ["FASE_RECURSAL", "AGUARDANDO_TRANSITO"],
    "FASE_RECURSAL",
  ),
  iniciarRecurso(
    "RECURSO_EM_LIQUIDACAO",
    ["AGUARDANDO_HOMOLOGACAO"],
    "AGUARDANDO_HOMOLOGACAO",
  ),
  iniciarRecurso(
    "RECURSO_EM_EXECUCAO",
    ["AGUARDANDO_EXECUCAO"],
    "AGUARDANDO_EXECUCAO",
  ),

  // Resultado de audiência que interessa à raiz (SUBFLOW_ENDED automático).
  {
    key: "PERICIA_POR_AUDIENCIA",
    on: "SUBFLOW_ENDED",
    subflowKey: SUBFLOW_KEYS.AUDIENCIA,
    outcome: "PERICIA",
    from: ["FASE_CONHECIMENTO"],
    to: "FASE_CONHECIMENTO",
    effects: [periciaPorAudiencia],
  },
  {
    key: "INSTRUCAO_ENCERRADA",
    on: "SUBFLOW_ENDED",
    subflowKey: SUBFLOW_KEYS.AUDIENCIA,
    outcome: "INSTRUCAO_ENCERRADA",
    from: ["FASE_CONHECIMENTO"],
    to: "FASE_CONHECIMENTO",
    context: [
      set("conhecimento.instrucaoEncerrada", true),
      set("conhecimento.audienciaInstrucao", fact("$signal.childInstanceId")),
    ],
  },
];

export const TRABALHISTA_GRAPH = {
  initialNode: "ENTRADA",
  nodes: NODES,
  globalTransitions: GLOBALS,
} satisfies WorkflowGraph;

export const TRABALHISTA_DEFINITION: WorkflowDefinitionInput = {
  key: DEFINITION_KEYS.TRABALHISTA,
  version: TRABALHISTA_BUNDLE_VERSION,
  engineVersion: TRABALHISTA_ENGINE_VERSION,
  definition: TRABALHISTA_GRAPH,
};
