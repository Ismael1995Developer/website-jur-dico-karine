/**
 * FIXTURE DE TESTE do motor — NÃO é template jurídico e nunca é publicado no
 * banco. Existe só para exercitar a engine com um grafo pequeno e genérico:
 *
 *   START → COLETAR (TASK) → AVALIAR (DECISION)
 *     SIM   → ROTEAR (AUTO) → [prioridade ALTA] MARCAR_URGENTE (AUTO) → AGUARDAR
 *                           → [senão]                                  → AGUARDAR
 *     NAO   → COLETAR (laço legítimo: volta a pedir informação)
 *     OUTRO → COLETAR (exige texto)
 *   AGUARDAR (WAIT)
 *     JUDICIAL_EVENT:DECISAO_FINAL   → ENCERRADO (END)
 *     DOMAIN_EVENT:EXAME_SOLICITADO  → EXAME (SUBFLOW)
 *   EXAME (SUBFLOW) — SUBFLOW_ENDED:REFAZER → EXAME (repetível); senão → AGUARDAR
 *   Globais: GLOBAL_ACTION:CANCEL_CASE → CANCELADO (de qualquer nó, inclusive
 *              com o caso PAUSED);
 *            JUDICIAL_EVENT:ACORDO_HOMOLOGADO → ENCERRADO (só de AGUARDAR/EXAME)
 *            GLOBAL_ACTION:REOPEN → COLETAR (só de AGUARDAR; não vale em PAUSED)
 *            GLOBAL_ACTION:SUSPEND / RESUME — lifecycle: ACTIVE ⇄ PAUSED no
 *              mesmo nó
 */
import type { WorkflowDefinitionInput } from "../definition/compile";

export const TEST_FIXTURE_DEFINITION_JSON = {
  initialNode: "COLETAR",
  nodes: [
    {
      key: "COLETAR",
      type: "TASK",
      label: "Coletar informações",
      boardColumn: "COLETA",
      task: {
        title: "Coletar informações do pedido",
        actionType: "Coleta",
        checklist: [
          { title: "Documento principal" },
          { title: "Anexo opcional", required: false },
        ],
      },
      onEnter: [
        {
          kind: "CREATE_REMINDER",
          key: "lembrete-coleta",
          title: "Cobrar informações pendentes",
          params: { daysAfter: 3 },
        },
      ],
      transitions: [{ on: "TASK_COMPLETED", to: "AVALIAR" }],
    },
    {
      key: "AVALIAR",
      type: "DECISION",
      label: "Avaliar pedido",
      boardColumn: "ANALISE",
      question: "O pedido pode seguir?",
      options: [
        {
          key: "SIM",
          label: "Sim",
          to: "ROTEAR",
          context: [{ op: "SET", path: "avaliacao.resultado", value: "SIM" }],
        },
        { key: "NAO", label: "Não, falta informação", to: "COLETAR" },
        {
          key: "OUTRO",
          label: "Outro",
          to: "COLETAR",
          allowOther: true,
          context: [
            {
              op: "SET",
              path: "avaliacao.observacao",
              value: { $fact: "$signal.otherText" },
            },
          ],
        },
      ],
    },
    {
      key: "ROTEAR",
      type: "AUTO",
      label: "Roteamento automático",
      boardColumn: "ANALISE",
      transitions: [
        {
          on: "AUTO",
          to: "MARCAR_URGENTE",
          when: { fact: "prioridade", equals: "ALTA" },
        },
        { on: "AUTO", to: "AGUARDAR" },
      ],
    },
    {
      key: "MARCAR_URGENTE",
      type: "AUTO",
      label: "Marcar urgência",
      boardColumn: "ANALISE",
      transitions: [
        {
          on: "AUTO",
          to: "AGUARDAR",
          context: [{ op: "SET", path: "urgente", value: true }],
          effects: [
            {
              kind: "CREATE_DEADLINE",
              key: "prazo-interno",
              title: "Prazo interno de urgência",
              params: { kind: "INTERNO", days: 2 },
            },
          ],
        },
      ],
    },
    {
      key: "AGUARDAR",
      type: "WAIT",
      label: "Aguardando resultado",
      boardColumn: "AGUARDANDO",
      transitions: [
        { on: "JUDICIAL_EVENT", event: "DECISAO_FINAL", to: "ENCERRADO" },
        {
          on: "DOMAIN_EVENT",
          event: "EXAME_SOLICITADO",
          to: "EXAME",
          effects: [
            {
              kind: "CREATE_HEARING",
              key: "data-exame",
              params: { date: { $fact: "$signal.payload.date" } },
            },
          ],
        },
      ],
    },
    {
      key: "EXAME",
      type: "SUBFLOW",
      label: "Exame em andamento",
      boardColumn: "EXAME",
      subflow: { definitionKey: "fixture-exame", subflowKey: "EXAME" },
      transitions: [
        { on: "SUBFLOW_ENDED", outcome: "REFAZER", to: "EXAME" },
        { on: "SUBFLOW_ENDED", to: "AGUARDAR" },
      ],
    },
    {
      key: "ENCERRADO",
      type: "END",
      label: "Encerrado",
      boardColumn: "ENCERRADO",
      closeReason: "CONCLUIDO",
      onEnter: [
        { kind: "SET_PROCESS_STATUS", key: "arquivar", status: "finalizado" },
      ],
    },
    {
      key: "CANCELADO",
      type: "END",
      label: "Cancelado",
      boardColumn: "ENCERRADO",
      closeReason: "CANCELADO",
    },
  ],
  globalTransitions: [
    {
      key: "CANCELAR",
      on: "GLOBAL_ACTION",
      action: "CANCEL_CASE",
      to: "CANCELADO",
      allowWhenPaused: true,
      context: [
        {
          op: "SET",
          path: "cancelamento.motivo",
          value: { $fact: "$signal.payload.motivo" },
        },
      ],
    },
    {
      key: "ACORDO",
      on: "JUDICIAL_EVENT",
      event: "ACORDO_HOMOLOGADO",
      from: ["AGUARDAR", "EXAME"],
      to: "ENCERRADO",
    },
    {
      key: "REABRIR",
      on: "GLOBAL_ACTION",
      action: "REOPEN",
      from: ["AGUARDAR"],
      to: "COLETAR",
    },
    {
      key: "SUSPENDER",
      on: "GLOBAL_ACTION",
      action: "SUSPEND",
      lifecycle: "SUSPEND",
    },
    {
      key: "RETOMAR",
      on: "GLOBAL_ACTION",
      action: "RESUME",
      lifecycle: "RESUME",
    },
  ],
};

export const TEST_FIXTURE_DEFINITION: WorkflowDefinitionInput = {
  key: "fixture-teste",
  version: 1,
  engineVersion: 1,
  definition: TEST_FIXTURE_DEFINITION_JSON,
};
