import { afterEach, describe, expect, it, vi } from "vitest";
import {
  compileWorkflowDefinition,
  type CompiledWorkflowDefinition,
  type WorkflowDefinitionInput,
} from "../definition/compile";
import { parseWorkflowGraph } from "../definition/schema";
import type { JsonObject } from "../definition/types";
import {
  TEST_FIXTURE_DEFINITION,
  TEST_FIXTURE_DEFINITION_JSON,
} from "../templates/test-fixture";
import { decide } from "./decide";
import {
  WorkflowAutoLoopError,
  WorkflowDecisionOptionError,
  WorkflowInvalidNodeError,
  WorkflowSignalNotAcceptedError,
} from "./errors";
import { workflowKeys } from "./keys";
import { MAX_AUTO_STEPS } from "./rules";
import type { WorkflowSignalInput } from "./signals";
import {
  initialWorkflowState,
  type DecisionResult,
  type WorkflowState,
} from "./types";

const definition = compileWorkflowDefinition(TEST_FIXTURE_DEFINITION);
const NOW = new Date("2026-09-29T12:00:00.000Z");
const USER = { source: "USER", actorId: 7 } as const;

function run(
  state: WorkflowState,
  signal: WorkflowSignalInput,
  def = definition,
): DecisionResult {
  return decide({ definition: def, state, signal, now: NOW });
}

/** O que a Rodada 2B fará: gravar o resultado como novo estado do caso. */
function nextState(
  state: WorkflowState,
  result: DecisionResult,
): WorkflowState {
  return {
    ...state,
    status: result.status,
    currentNodeKey: result.toNodeKey,
    boardColumn: result.boardColumn,
    nodeVisit: result.nodeVisit,
    visits: result.visits,
    context: result.context,
    lockVersion: result.lockVersion,
  };
}

function apply(state: WorkflowState, signal: WorkflowSignalInput) {
  const result = run(state, signal);
  return { result, state: nextState(state, result) };
}

const start = (context: JsonObject = {}) =>
  apply(initialWorkflowState(context), {
    type: "START",
    signalKey: workflowKeys.start(),
    source: "SYSTEM",
  });

type SignalIn<T extends WorkflowSignalInput["type"]> = Extract<
  WorkflowSignalInput,
  { type: T }
>;

const completeTask = (
  state: WorkflowState,
  taskId = 100,
): SignalIn<"TASK_COMPLETED"> => ({
  type: "TASK_COMPLETED",
  signalKey: workflowKeys.taskCompleted(taskId),
  taskRef: workflowKeys.taskRef(state.currentNodeKey!, state.nodeVisit),
  taskId,
  ...USER,
});

const answer = (
  state: WorkflowState,
  optionKey: string,
  otherText?: string,
): SignalIn<"DECISION_ANSWERED"> => ({
  type: "DECISION_ANSWERED",
  signalKey: workflowKeys.decision(state.currentNodeKey!, state.nodeVisit),
  nodeKey: state.currentNodeKey!,
  nodeVisit: state.nodeVisit,
  optionKey,
  otherText,
  ...USER,
});

const judicial = (eventType: string, id = 1): WorkflowSignalInput => ({
  type: "JUDICIAL_EVENT",
  signalKey: workflowKeys.judicialEvent(id),
  eventType,
  judicialEventId: id,
  source: "API",
});

const globalAction = (
  action: string,
  requestKey = "req-1",
  payload?: JsonObject,
): WorkflowSignalInput => ({
  type: "GLOBAL_ACTION",
  signalKey: workflowKeys.globalAction(action, requestKey),
  action,
  payload,
  ...USER,
});

const override = (
  targetNodeKey: string,
  reason?: string,
  requestKey = "req-9",
): WorkflowSignalInput => ({
  type: "MANUAL_OVERRIDE",
  signalKey: workflowKeys.manualOverride(requestKey),
  targetNodeKey,
  reason: reason as string,
  ...USER,
});

const requestExam = (): WorkflowSignalInput => ({
  type: "DOMAIN_EVENT",
  signalKey: workflowKeys.domainEvent("EXAME_SOLICITADO", 1),
  eventType: "EXAME_SOLICITADO",
  payload: { date: "2026-10-15T14:00:00.000Z" },
  source: "USER",
});

/** SUBFLOW_ENDED do subfluxo aguardado na visita atual de EXAME. */
const ended = (
  state: WorkflowState,
  outcome?: string,
): SignalIn<"SUBFLOW_ENDED"> => ({
  type: "SUBFLOW_ENDED",
  signalKey: workflowKeys.subflowEnded(900),
  subflowKey: "EXAME",
  spawnRef: workflowKeys.spawnRef("EXAME", state.nodeVisit),
  outcome,
  childInstanceId: 900,
  source: "SYSTEM",
});

/** COLETAR → (tarefa concluída) → AVALIAR. */
function atAvaliar(context: JsonObject = {}) {
  const { state } = start(context);
  return apply(state, completeTask(state)).state;
}

/** COLETAR → AVALIAR → SIM → (AUTO) → AGUARDAR. */
function atAguardar(context: JsonObject = {}) {
  const state = atAvaliar(context);
  return apply(state, answer(state, "SIM")).state;
}

/** AGUARDAR → EXAME (SUBFLOW aguardando a visita 1 do subfluxo). */
const inExam = () => apply(atAguardar(), requestExam()).state;

function catchError(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("esperava erro, mas decide() aceitou o sinal");
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("decide — START e TASK", () => {
  it("START entra no nó inicial e pede a tarefa do nó + onEnter", () => {
    const { result } = start();
    expect(result).toMatchObject({
      accepted: true,
      fromNodeKey: null,
      toNodeKey: "COLETAR",
      boardColumn: "COLETA",
      status: "ACTIVE",
      nodeVisit: 1,
      visits: { COLETAR: 1 },
      nodeEnteredAt: NOW.toISOString(),
      lockVersion: 1,
    });
    expect(result.effects).toEqual([
      {
        effectKey: "task:COLETAR:1",
        nodeKey: "COLETAR",
        nodeVisit: 1,
        origin: "ENGINE",
        kind: "CREATE_TASK",
        params: {
          taskRef: "task:COLETAR:1",
          title: "Coletar informações do pedido",
          actionType: "Coleta",
          checklist: [
            { title: "Documento principal", required: true },
            { title: "Anexo opcional", required: false },
          ],
        },
      },
      {
        effectKey: "enter:COLETAR:1:lembrete-coleta",
        nodeKey: "COLETAR",
        nodeVisit: 1,
        origin: "ON_ENTER",
        kind: "CREATE_REMINDER",
        params: { daysAfter: 3, title: "Cobrar informações pendentes" },
      },
    ]);
  });

  it("I. TASK_COMPLETED da tarefa atual move TASK → DECISION, sem pedir para fechar a tarefa", () => {
    const { state } = start();
    const result = run(state, completeTask(state));
    expect(result).toMatchObject({
      fromNodeKey: "COLETAR",
      toNodeKey: "AVALIAR",
      boardColumn: "ANALISE",
    });
    expect(result.steps[0]).toMatchObject({
      signalType: "TASK_COMPLETED",
      signalKey: "task:100:done",
      transitionRef: "node:COLETAR/t:0",
      actorId: 7,
      source: "USER",
    });
    expect(result.effects.map((e) => e.kind)).not.toContain("COMPLETE_TASK");
  });

  it("J. sinal errado em TASK é rejeitado: outra tarefa, evento sem transição, resposta de decisão", () => {
    const { state } = start();
    expect(
      catchError(() =>
        run(state, { ...completeTask(state), taskRef: "task:COLETAR:9" }),
      ),
    ).toMatchObject({ code: "TASK_MISMATCH", status: 409 });
    expect(
      catchError(() => run(state, judicial("DECISAO_FINAL"))),
    ).toBeInstanceOf(WorkflowSignalNotAcceptedError);
    expect(
      catchError(() =>
        run(state, {
          type: "DECISION_ANSWERED",
          signalKey: "decision:AVALIAR:1",
          nodeKey: "AVALIAR",
          nodeVisit: 1,
          optionKey: "SIM",
          ...USER,
        }),
      ),
    ).toMatchObject({ code: "DECISION_NOT_CURRENT" });
  });

  it("START em caso já iniciado e sinal em caso não iniciado são recusados", () => {
    const { state } = start();
    expect(
      catchError(() =>
        run(state, { type: "START", signalKey: "start", source: "SYSTEM" }),
      ),
    ).toMatchObject({ code: "ALREADY_STARTED" });
    expect(
      catchError(() => run(initialWorkflowState(), judicial("DECISAO_FINAL"))),
    ).toMatchObject({ code: "NOT_STARTED" });
  });
});

describe("decide — DECISION", () => {
  it("K. opção válida escolhe o ramo certo e aplica o patch de contexto da opção", () => {
    const state = atAvaliar();
    const result = run(state, answer(state, "SIM"));
    expect(result.steps[0]).toMatchObject({
      signalType: "DECISION_ANSWERED",
      toNodeKey: "ROTEAR",
      optionKey: "SIM",
      transitionRef: "node:AVALIAR/option:SIM",
    });
    expect(result.context).toMatchObject({ avaliacao: { resultado: "SIM" } });
  });

  it("L. opção inexistente e decisão que não é a atual (visita velha) falham", () => {
    const state = atAvaliar();
    expect(catchError(() => run(state, answer(state, "TALVEZ")))).toMatchObject(
      {
        code: "UNKNOWN_OPTION",
        status: 400,
      },
    );
    expect(
      catchError(() => run(state, { ...answer(state, "SIM"), nodeVisit: 2 })),
    ).toBeInstanceOf(WorkflowDecisionOptionError);
  });

  it("M. opção 'Outro' exige texto; com texto, ele vai para o passo e para o contexto", () => {
    const state = atAvaliar();
    expect(catchError(() => run(state, answer(state, "OUTRO")))).toMatchObject({
      code: "OTHER_TEXT_REQUIRED",
    });
    expect(
      catchError(() => run(state, answer(state, "OUTRO", "   "))),
    ).toMatchObject({
      code: "OTHER_TEXT_REQUIRED",
    });
    const result = run(state, answer(state, "OUTRO", "  Cliente viajando  "));
    expect(result.steps[0]).toMatchObject({
      optionKey: "OUTRO",
      otherText: "Cliente viajando",
    });
    expect(result.context).toMatchObject({
      avaliacao: { observacao: "Cliente viajando" },
    });
  });

  it("texto livre em opção que não é 'Outro' não é gravado", () => {
    const state = atAvaliar();
    expect(
      run(state, answer(state, "NAO", "ignorado")).steps[0].otherText,
    ).toBeNull();
  });
});

describe("decide — AUTO", () => {
  it("U. cadeia AUTO roda até o nó que espera interação; AA. boardColumn acompanha o nó final", () => {
    let { state } = start({ prioridade: "ALTA" });
    state = apply(state, completeTask(state)).state;
    const result = run(state, answer(state, "SIM"));

    expect(
      result.steps.map((s) => [s.signalType, s.fromNodeKey, s.toNodeKey]),
    ).toEqual([
      ["DECISION_ANSWERED", "AVALIAR", "ROTEAR"],
      ["AUTO", "ROTEAR", "MARCAR_URGENTE"],
      ["AUTO", "MARCAR_URGENTE", "AGUARDAR"],
    ]);
    expect(result.steps.map((s) => s.signalKey)).toEqual([
      "decision:AVALIAR:1",
      "decision:AVALIAR:1#auto:1",
      "decision:AVALIAR:1#auto:2",
    ]);
    expect(result.steps.slice(1).every((s) => s.source === "SYSTEM")).toBe(
      true,
    );
    expect(result).toMatchObject({
      toNodeKey: "AGUARDAR",
      boardColumn: "AGUARDANDO",
      context: { prioridade: "ALTA", urgente: true },
    });
    expect(result.effects).toContainEqual(
      expect.objectContaining({
        kind: "CREATE_DEADLINE",
        effectKey: "on:decision:AVALIAR:1#auto:2:prazo-interno",
        params: {
          kind: "INTERNO",
          days: 2,
          title: "Prazo interno de urgência",
        },
      }),
    );
  });

  it("guard falso segue a transição de fallback", () => {
    let { state } = start({ prioridade: "BAIXA" });
    state = apply(state, completeTask(state)).state;
    const result = run(state, answer(state, "SIM"));
    expect(result.steps.map((s) => s.toNodeKey)).toEqual([
      "ROTEAR",
      "AGUARDAR",
    ]);
    expect(result.context).not.toHaveProperty("urgente");
  });

  function autoChain(length: number): WorkflowDefinitionInput {
    const nodes: unknown[] = [
      {
        key: "INICIO",
        type: "TASK",
        label: "Início",
        boardColumn: "COL",
        task: { title: "Início" },
        transitions: [{ on: "TASK_COMPLETED", to: "AUTO_1" }],
      },
    ];
    for (let i = 1; i <= length; i++) {
      nodes.push({
        key: `AUTO_${i}`,
        type: "AUTO",
        label: `Auto ${i}`,
        boardColumn: "COL",
        transitions: [
          { on: "AUTO", to: i === length ? "FIM" : `AUTO_${i + 1}` },
        ],
      });
    }
    nodes.push({ key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" });
    return {
      key: "fixture-auto",
      version: 1,
      engineVersion: 1,
      definition: { initialNode: "INICIO", nodes },
    };
  }

  /** Definition que NÃO passou pelo graph-validator (ex.: gravada antes de
   * uma regra nova) — só para exercitar a defesa de runtime. */
  function forgeCompiled(
    input: WorkflowDefinitionInput,
  ): CompiledWorkflowDefinition {
    const parsed = parseWorkflowGraph(input.definition);
    if (!parsed.success) throw new Error("fixture fora do schema");
    return {
      key: input.key,
      version: input.version,
      engineVersion: input.engineVersion,
      graph: parsed.graph,
      nodes: new Map(parsed.graph.nodes.map((node) => [node.key, node])),
    } as unknown as CompiledWorkflowDefinition;
  }

  /** START + conclusão da tarefa INICIO → entra na cadeia AUTO. */
  function runChain(def: CompiledWorkflowDefinition) {
    const started = decide({
      definition: def,
      state: initialWorkflowState(),
      signal: { type: "START", signalKey: "start", source: "SYSTEM" },
      now: NOW,
    });
    const state = nextState(initialWorkflowState(), started);
    return run(state, completeTask(state), def);
  }

  it(`V. limite AUTO compartilhado: ${MAX_AUTO_STEPS} seguidos compilam e rodam; ${MAX_AUTO_STEPS + 1} são recusados na compilação e, se escaparem, no runtime`, () => {
    const ok = runChain(compileWorkflowDefinition(autoChain(MAX_AUTO_STEPS)));
    expect(ok.toNodeKey).toBe("FIM");
    expect(ok.steps.filter((s) => s.signalType === "AUTO")).toHaveLength(
      MAX_AUTO_STEPS,
    );

    const tooLong = autoChain(MAX_AUTO_STEPS + 1);
    expect(catchError(() => compileWorkflowDefinition(tooLong))).toMatchObject({
      code: "INVALID_GRAPH",
      issues: [
        expect.objectContaining({
          code: "AUTO_CHAIN_TOO_LONG",
          nodeKey: "AUTO_1",
        }),
      ],
    });
    expect(catchError(() => runChain(forgeCompiled(tooLong)))).toBeInstanceOf(
      WorkflowAutoLoopError,
    );
  });
});

describe("decide — WAIT", () => {
  it("S. WAIT aceita o evento declarado → END (terminal, fecha o caso)", () => {
    const state = atAguardar();
    const result = run(state, judicial("DECISAO_FINAL", 55));
    expect(result).toMatchObject({
      toNodeKey: "ENCERRADO",
      status: "CLOSED",
      closeReason: "CONCLUIDO",
      signalKey: "event:55",
    });
    expect(result.effects).toContainEqual(
      expect.objectContaining({
        kind: "SET_PROCESS_STATUS",
        params: { status: "finalizado" },
      }),
    );
  });

  it("T. WAIT rejeita evento não declarado: o caso não se move", () => {
    const state = atAguardar();
    const before = structuredClone(state);
    expect(catchError(() => run(state, judicial("SENTENCA")))).toMatchObject({
      code: "NOT_ACCEPTED",
      status: 409,
    });
    expect(state).toEqual(before);
  });

  it("END é terminal: caso encerrado não recebe mais nenhum sinal", () => {
    const closed = apply(atAguardar(), judicial("DECISAO_FINAL")).state;
    expect(closed.status).toBe("CLOSED");
    expect(
      catchError(() =>
        run(closed, {
          type: "GLOBAL_ACTION",
          signalKey: "g",
          action: "CANCEL_CASE",
          ...USER,
        }),
      ),
    ).toMatchObject({ code: "INSTANCE_NOT_ACTIVE" });
  });
});

describe("decide — SUBFLOW", () => {
  it("W. entrar em SUBFLOW só DESCREVE o spawn (nada é criado) e resolve $fact do payload", () => {
    const result = run(atAguardar(), requestExam());
    expect(result.toNodeKey).toBe("EXAME");
    expect(result.effects).toEqual([
      expect.objectContaining({
        kind: "CREATE_HEARING",
        effectKey: "on:domain:EXAME_SOLICITADO:1:data-exame",
        params: { date: "2026-10-15T14:00:00.000Z" },
      }),
      expect.objectContaining({
        kind: "SPAWN_SUBFLOW",
        effectKey: "subflow:EXAME:1",
        origin: "ENGINE",
        params: {
          spawnRef: "subflow:EXAME:1",
          definitionKey: "fixture-exame",
          subflowKey: "EXAME",
          waitForEnd: true,
          // Sem `subflow.context` declarado: o filho nasce com `{}`.
          context: {},
        },
      }),
    ]);
  });

  it("X. SUBFLOW_ENDED do subfluxo desta visita avança o pai; outcome REFAZER repete (nova visita, novo spawnRef)", () => {
    const state = inExam();
    expect(run(state, ended(state, "CONCLUIDO")).toNodeKey).toBe("AGUARDAR");

    const redo = run(state, ended(state, "REFAZER"));
    expect(redo).toMatchObject({ toNodeKey: "EXAME", nodeVisit: 2 });
    expect(redo.effects).toContainEqual(
      expect.objectContaining({
        kind: "SPAWN_SUBFLOW",
        effectKey: "subflow:EXAME:2",
      }),
    );

    expect(
      catchError(() =>
        run(state, { ...ended(state), spawnRef: "subflow:EXAME:7" }),
      ),
    ).toMatchObject({ code: "NOT_ACCEPTED" });
  });
});

describe("decide — CANCEL_SUBFLOW (subfluxo aguardado nunca fica órfão)", () => {
  const cancelExam = (visit = 1) => ({
    effectKey: `subflow:EXAME:${visit}:cancel`,
    nodeKey: "EXAME",
    nodeVisit: visit,
    origin: "ENGINE",
    kind: "CANCEL_SUBFLOW",
    params: {
      spawnRef: `subflow:EXAME:${visit}`,
      subflowKey: "EXAME",
      resolution: "SUPERSEDED",
    },
  });

  it("1. MANUAL_OVERRIDE que abandona o SUBFLOW aguardado pede CANCEL_SUBFLOW antes dos efeitos do destino", () => {
    const result = run(inExam(), override("COLETAR", "Exame dispensado"));
    expect(result.toNodeKey).toBe("COLETAR");
    expect(result.effects[0]).toEqual(cancelExam());
    expect(result.effects.map((e) => e.kind)).toEqual([
      "CANCEL_SUBFLOW",
      "CREATE_TASK",
      "CREATE_REMINDER",
    ]);
  });

  it("2. global de encerramento (ação ou evento) que abandona o SUBFLOW aguardado pede CANCEL_SUBFLOW", () => {
    const state = inExam();
    const canceled = run(state, globalAction("CANCEL_CASE"));
    expect(canceled).toMatchObject({
      toNodeKey: "CANCELADO",
      status: "CLOSED",
    });
    expect(canceled.effects).toEqual([cancelExam()]);

    const agreement = run(state, judicial("ACORDO_HOMOLOGADO"));
    expect(agreement).toMatchObject({
      toNodeKey: "ENCERRADO",
      status: "CLOSED",
    });
    expect(agreement.effects[0]).toEqual(cancelExam());
  });

  it("3. SUBFLOW_ENDED do subfluxo aguardado encerra normalmente: nunca pede cancelamento", () => {
    const state = inExam();
    for (const outcome of ["CONCLUIDO", "REFAZER", undefined]) {
      const kinds = run(state, ended(state, outcome)).effects.map(
        (e) => e.kind,
      );
      expect(kinds, String(outcome)).not.toContain("CANCEL_SUBFLOW");
    }
  });

  it("4. subfluxo 'dispara e segue' (waitForEnd=false) não é cancelado quando o pai muda de nó", () => {
    const def = compileWorkflowDefinition({
      key: "fixture-dispara-e-segue",
      version: 1,
      engineVersion: 1,
      definition: {
        initialNode: "PEDIR",
        nodes: [
          {
            key: "PEDIR",
            type: "TASK",
            label: "Pedir",
            boardColumn: "COL",
            task: { title: "Pedir" },
            transitions: [
              {
                on: "TASK_COMPLETED",
                to: "AGUARDAR",
                effects: [
                  {
                    kind: "SPAWN_SUBFLOW",
                    key: "paralelo",
                    subflow: {
                      definitionKey: "fixture-exame",
                      subflowKey: "EXAME",
                    },
                  },
                ],
              },
            ],
          },
          {
            key: "AGUARDAR",
            type: "WAIT",
            label: "Aguardar",
            boardColumn: "COL",
            transitions: [{ on: "DOMAIN_EVENT", event: "PRONTO", to: "FIM" }],
          },
          { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
        ],
        globalTransitions: [
          {
            key: "CANCELAR",
            on: "GLOBAL_ACTION",
            action: "CANCEL_CASE",
            to: "FIM",
          },
        ],
      },
    });
    const started = run(
      initialWorkflowState(),
      { type: "START", signalKey: "start", source: "SYSTEM" },
      def,
    );
    let state = nextState(initialWorkflowState(), started);
    const spawned = run(state, completeTask(state), def);
    expect(spawned.effects).toContainEqual(
      expect.objectContaining({
        kind: "SPAWN_SUBFLOW",
        params: expect.objectContaining({ waitForEnd: false }),
      }),
    );
    state = nextState(state, spawned);

    for (const signal of [
      globalAction("CANCEL_CASE"),
      override("FIM", "Encerrar"),
      {
        type: "DOMAIN_EVENT",
        signalKey: "domain:PRONTO:1",
        eventType: "PRONTO",
        source: "SYSTEM",
      } as const,
    ]) {
      const kinds = run(state, signal, def).effects.map((e) => e.kind);
      expect(kinds).not.toContain("CANCEL_SUBFLOW");
    }
  });

  it("5. effectKey do cancelamento é determinístico, por visita, e não colide com o spawn", () => {
    const first = inExam();
    const redo = override("EXAME", "Refazer do zero", "req-4");
    const a = run(first, redo);
    expect(run(first, redo)).toEqual(a);
    expect(a.effects.map((e) => e.effectKey)).toEqual([
      "subflow:EXAME:1:cancel",
      "subflow:EXAME:2",
    ]);

    const second = nextState(first, a);
    expect(run(second, globalAction("CANCEL_CASE")).effects).toEqual([
      cancelExam(2),
    ]);
  });
});

describe("decide — transições globais e MANUAL_OVERRIDE", () => {
  it("Y. global funciona fora do caminho normal: cancelar de dentro de uma TASK fecha a tarefa aberta", () => {
    const { state } = start();
    const result = run(state, {
      type: "GLOBAL_ACTION",
      signalKey: workflowKeys.globalAction("CANCEL_CASE", "req-1"),
      action: "CANCEL_CASE",
      payload: { motivo: "Desistência" },
      ...USER,
    });
    expect(result).toMatchObject({
      toNodeKey: "CANCELADO",
      status: "CLOSED",
      closeReason: "CANCELADO",
      context: { cancelamento: { motivo: "Desistência" } },
    });
    expect(result.steps[0].transitionRef).toBe("global:CANCELAR");
    expect(result.effects).toContainEqual({
      effectKey: "task:COLETAR:1:complete",
      nodeKey: "COLETAR",
      nodeVisit: 1,
      origin: "ENGINE",
      kind: "COMPLETE_TASK",
      params: { taskRef: "task:COLETAR:1", resolution: "SUPERSEDED" },
    });
  });

  it("global com `from` só vale dos nós declarados", () => {
    expect(run(atAguardar(), judicial("ACORDO_HOMOLOGADO")).toNodeKey).toBe(
      "ENCERRADO",
    );
    const { state } = start();
    expect(
      catchError(() => run(state, judicial("ACORDO_HOMOLOGADO"))),
    ).toMatchObject({ code: "NOT_ACCEPTED" });
  });

  it("Z. MANUAL_OVERRIDE exige reason e destino existente", () => {
    const { state } = start();
    expect(catchError(() => run(state, override("AGUARDAR")))).toMatchObject({
      code: "INVALID_SIGNAL",
      status: 400,
    });
    expect(
      catchError(() => run(state, override("AGUARDAR", "   "))),
    ).toMatchObject({
      code: "INVALID_SIGNAL",
    });
    expect(
      catchError(() => run(state, override("NAO_EXISTE", "motivo"))),
    ).toBeInstanceOf(WorkflowInvalidNodeError);

    const result = run(state, override("AGUARDAR", "Correção de fluxo"));
    expect(result.steps[0]).toMatchObject({
      signalType: "MANUAL_OVERRIDE",
      transitionRef: "override",
      note: "Correção de fluxo",
      toNodeKey: "AGUARDAR",
    });
    expect(result.effects.map((e) => e.kind)).toEqual(["COMPLETE_TASK"]);
  });
});

describe("decide — visitas, contexto e pureza", () => {
  it("AB. nodeVisit incrementa ao voltar a um nó; tarefa da visita anterior não conclui a nova", () => {
    let { state } = start();
    state = apply(state, completeTask(state)).state;
    const { result, state: back } = apply(state, answer(state, "NAO"));

    expect(result).toMatchObject({
      toNodeKey: "COLETAR",
      nodeVisit: 2,
      visits: { COLETAR: 2, AVALIAR: 1 },
    });
    expect(result.effects[0]).toMatchObject({
      kind: "CREATE_TASK",
      effectKey: "task:COLETAR:2",
    });
    expect(
      catchError(() =>
        run(back, { ...completeTask(back), taskRef: "task:COLETAR:1" }),
      ),
    ).toMatchObject({ code: "TASK_MISMATCH" });
    expect(run(back, completeTask(back)).toNodeKey).toBe("AVALIAR");
  });

  it("R. contexto e estado de entrada nunca são mutados", () => {
    let { state } = start({ prioridade: "ALTA", dados: { lista: [1, 2] } });
    state = apply(state, completeTask(state)).state;
    const frozen = deepFreeze(structuredClone(state));
    const snapshot = structuredClone(frozen);

    const result = run(frozen, answer(frozen, "SIM"));

    expect(frozen).toEqual(snapshot);
    expect(result.context).not.toBe(frozen.context);
    expect(result.context).toMatchObject({
      urgente: true,
      dados: { lista: [1, 2] },
    });
    expect(result.visits).not.toBe(frozen.visits);
  });

  it("determinístico: mesma entrada ⇒ mesmo resultado; relógio global é ignorado", () => {
    const { state } = start();
    const first = run(state, completeTask(state));
    vi.useFakeTimers({ now: new Date("2000-01-01T00:00:00.000Z") });
    const second = run(state, completeTask(state));
    expect(second).toEqual(first);
    expect(second.nodeEnteredAt).toBe(NOW.toISOString());
  });

  it("AF. requestedEffects são só dados JSON — nenhuma função, nada executado", () => {
    let { state } = start({ prioridade: "ALTA" });
    state = apply(state, completeTask(state)).state;
    const result = run(state, answer(state, "SIM"));

    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    const walk = (value: unknown): void => {
      expect(typeof value).not.toBe("function");
      if (value && typeof value === "object")
        Object.values(value).forEach(walk);
    };
    walk(result.effects);
  });

  it("percurso completo: signalKeys e effectKeys nunca se repetem (ledger idempotente)", () => {
    const signalKeys: string[] = [];
    const effectKeys: string[] = [];
    const record = (result: DecisionResult) => {
      signalKeys.push(...result.steps.map((s) => s.signalKey));
      effectKeys.push(...result.effects.map((e) => e.effectKey));
    };
    const step = (state: WorkflowState, signal: WorkflowSignalInput) => {
      const out = apply(state, signal);
      record(out.result);
      return out.state;
    };

    let state = initialWorkflowState({ prioridade: "ALTA" });
    state = step(state, {
      type: "START",
      signalKey: "start",
      source: "SYSTEM",
    });
    state = step(state, completeTask(state, 1));
    state = step(state, answer(state, "NAO"));
    state = step(state, completeTask(state, 2));
    state = step(state, answer(state, "SIM"));
    state = step(state, {
      type: "DOMAIN_EVENT",
      signalKey: "domain:EXAME_SOLICITADO:1",
      eventType: "EXAME_SOLICITADO",
      source: "USER",
    });
    for (const [outcome, child] of [
      ["REFAZER", 1],
      ["CONCLUIDO", 2],
    ] as const) {
      state = step(state, {
        type: "SUBFLOW_ENDED",
        signalKey: workflowKeys.subflowEnded(child),
        subflowKey: "EXAME",
        spawnRef: workflowKeys.spawnRef("EXAME", state.nodeVisit),
        outcome,
        source: "SYSTEM",
      });
    }
    state = step(state, judicial("DECISAO_FINAL", 3));

    expect(state).toMatchObject({
      status: "CLOSED",
      currentNodeKey: "ENCERRADO",
    });
    expect(new Set(signalKeys).size).toBe(signalKeys.length);
    expect(new Set(effectKeys).size).toBe(effectKeys.length);
  });

  it("entradas inválidas: now inválido, sinal mal formado, nó atual inexistente", () => {
    const { state } = start();
    expect(
      catchError(() =>
        decide({
          definition,
          state,
          signal: completeTask(state),
          now: new Date("x"),
        }),
      ),
    ).toMatchObject({ code: "INVALID_INPUT" });
    expect(
      catchError(() =>
        run(state, { type: "TELEPORT", signalKey: "x" } as never),
      ),
    ).toMatchObject({ code: "INVALID_SIGNAL" });
    expect(
      catchError(() =>
        run({ ...state, currentNodeKey: "SUMIU" }, completeTask(state)),
      ),
    ).toMatchObject({ code: "STATE_NODE_UNKNOWN" });
  });
});

describe("decide — lifecycle SUSPEND/RESUME", () => {
  const suspend = (requestKey = "s1") => globalAction("SUSPEND", requestKey);
  const resume = (requestKey = "r1") => globalAction("RESUME", requestKey);
  const pause = (state: WorkflowState) => apply(state, suspend()).state;

  /** O que suspender/retomar NÃO pode mudar. */
  const position = (state: WorkflowState) => ({
    currentNodeKey: state.currentNodeKey,
    boardColumn: state.boardColumn,
    nodeVisit: state.nodeVisit,
    visits: state.visits,
  });

  function expectPausedRejection(
    state: WorkflowState,
    signal: WorkflowSignalInput,
  ) {
    const before = structuredClone(state);
    expect(catchError(() => run(state, signal))).toMatchObject({
      code: "INSTANCE_PAUSED",
      status: 409,
    });
    expect(state).toEqual(before);
  }

  /** COLETAR na 2ª visita (AVALIAR → NAO), com contexto preenchido. */
  function secondVisit() {
    const state = atAvaliar({ prioridade: "BAIXA", dados: { lista: [1] } });
    return apply(state, answer(state, "NAO")).state;
  }

  it("1. ACTIVE + SUSPEND: mesmo nó, status PAUSED; tarefa aberta e subfluxo aguardado seguem intactos", () => {
    const { state } = start();
    const result = run(state, suspend());
    expect(result).toMatchObject({
      fromNodeKey: "COLETAR",
      toNodeKey: "COLETAR",
      boardColumn: "COLETA",
      status: "PAUSED",
      nodeVisit: 1,
      visits: { COLETAR: 1 },
      nodeEnteredAt: null,
      lockVersion: state.lockVersion + 1,
    });
    expect(result.steps).toEqual([
      expect.objectContaining({
        signalType: "GLOBAL_ACTION",
        fromNodeKey: "COLETAR",
        toNodeKey: "COLETAR",
        toNodeVisit: 1,
        transitionRef: "global:SUSPENDER",
        lifecycle: "SUSPEND",
        contextPatch: [],
      }),
    ]);
    expect(result.effects).toEqual([]);

    const atExam = run(inExam(), suspend());
    expect(atExam).toMatchObject({ toNodeKey: "EXAME", status: "PAUSED" });
    expect(atExam.effects).toEqual([]);
  });

  it("2. PAUSED + TASK_COMPLETED é rejeitado", () => {
    const paused = pause(start().state);
    expectPausedRejection(paused, completeTask(paused));
  });

  it("3. PAUSED + DECISION_ANSWERED é rejeitado", () => {
    const paused = pause(atAvaliar());
    expectPausedRejection(paused, answer(paused, "SIM"));
  });

  it("4. PAUSED + JUDICIAL_EVENT é rejeitado pelo motor (inclusive o que casaria com global); DOMAIN_EVENT e SUBFLOW_ENDED também", () => {
    const waiting = pause(atAguardar());
    expectPausedRejection(waiting, judicial("DECISAO_FINAL"));
    expectPausedRejection(waiting, judicial("ACORDO_HOMOLOGADO"));
    expectPausedRejection(waiting, requestExam());
    const exam = pause(inExam());
    expectPausedRejection(exam, ended(exam, "CONCLUIDO"));
  });

  it("5. PAUSED + RESUME: mesmo nó, volta a ACTIVE e a tarefa aberta continua valendo", () => {
    const paused = pause(start().state);
    const result = run(paused, resume());
    expect(result).toMatchObject({
      toNodeKey: "COLETAR",
      status: "ACTIVE",
      nodeEnteredAt: null,
    });
    expect(result.steps[0]).toMatchObject({
      transitionRef: "global:RETOMAR",
      lifecycle: "RESUME",
    });
    expect(result.effects).toEqual([]);

    const resumed = nextState(paused, result);
    expect(run(resumed, completeTask(resumed)).toNodeKey).toBe("AVALIAR");
  });

  it("6. nodeVisit, visits e boardColumn não mudam ao suspender nem ao retomar", () => {
    const state = secondVisit();
    expect(position(state)).toMatchObject({
      currentNodeKey: "COLETAR",
      nodeVisit: 2,
    });
    const paused = apply(state, suspend());
    expect(paused.result.steps[0].toNodeVisit).toBe(2);
    expect(position(paused.state)).toEqual(position(state));
    const resumed = apply(paused.state, resume());
    expect(position(resumed.state)).toEqual(position(state));
  });

  it("7. contexto não muda quando a transição de lifecycle não declara patch", () => {
    const state = secondVisit();
    const paused = apply(state, suspend());
    const resumed = apply(paused.state, resume());
    for (const { result } of [paused, resumed]) {
      expect(result.contextPatch).toEqual([]);
      expect(result.context).toEqual(state.context);
    }
  });

  it("8. encerramento global autorizado (allowWhenPaused) funciona a partir de PAUSED", () => {
    const paused = pause(start().state);
    const result = run(
      paused,
      globalAction("CANCEL_CASE", "req-2", { motivo: "Desistência" }),
    );
    expect(result).toMatchObject({
      toNodeKey: "CANCELADO",
      status: "CLOSED",
      closeReason: "CANCELADO",
      nodeEnteredAt: NOW.toISOString(),
      context: { cancelamento: { motivo: "Desistência" } },
    });
    expect(result.effects.map((e) => e.kind)).toEqual(["COMPLETE_TASK"]);

    const exam = run(pause(inExam()), globalAction("CANCEL_CASE"));
    expect(exam.effects.map((e) => e.kind)).toEqual(["CANCEL_SUBFLOW"]);
  });

  it("9. ação global não autorizada em PAUSED é rejeitada; RESUME em caso ativo também", () => {
    const waiting = atAguardar();
    expect(run(waiting, globalAction("REOPEN")).toNodeKey).toBe("COLETAR");

    const paused = pause(waiting);
    for (const action of ["REOPEN", "SUSPEND", "NAO_EXISTE"]) {
      expectPausedRejection(paused, globalAction(action));
    }
    expect(catchError(() => run(waiting, resume()))).toMatchObject({
      code: "NOT_ACCEPTED",
    });
  });

  it("10. definition com lifecycle incoerente não compila (o motor nunca a recebe)", () => {
    const withoutResume = {
      ...TEST_FIXTURE_DEFINITION_JSON,
      globalTransitions: TEST_FIXTURE_DEFINITION_JSON.globalTransitions.filter(
        (global) => global.key !== "RETOMAR",
      ),
    };
    expect(
      catchError(() =>
        compileWorkflowDefinition({
          ...TEST_FIXTURE_DEFINITION,
          definition: withoutResume,
        }),
      ),
    ).toMatchObject({
      code: "INVALID_GRAPH",
      issues: [expect.objectContaining({ code: "SUSPEND_WITHOUT_RESUME" })],
    });
  });

  it("MANUAL_OVERRIDE: funciona em ACTIVE; em PAUSED é INSTANCE_PAUSED (caso congelado no nó) e volta a valer após RESUME", () => {
    const active = start().state;
    const moved = run(active, override("AGUARDAR", "Correção de fluxo"));
    expect(moved).toMatchObject({ toNodeKey: "AGUARDAR", status: "ACTIVE" });
    expect(moved.effects.map((e) => e.kind)).toEqual(["COMPLETE_TASK"]);

    const paused = pause(active);
    expectPausedRejection(paused, override("AGUARDAR", "Correção de fluxo"));
    expectPausedRejection(paused, override("NAO_EXISTE", "Destino inválido"));

    const resumed = apply(paused, resume()).state;
    expect(
      run(resumed, override("AGUARDAR", "Correção de fluxo")),
    ).toMatchObject({ toNodeKey: "AGUARDAR", status: "ACTIVE" });
  });

  it("patch/efeitos de lifecycle só se declarados — no nó e visita atuais", () => {
    const json = structuredClone(TEST_FIXTURE_DEFINITION_JSON);
    Object.assign(json.globalTransitions.find((g) => g.key === "SUSPENDER")!, {
      context: [
        {
          op: "SET",
          path: "suspensao.motivo",
          value: { $fact: "$signal.payload.motivo" },
        },
      ],
      effects: [
        {
          kind: "CREATE_REMINDER",
          key: "revisar-suspensao",
          title: "Revisar suspensão",
          params: { daysAfter: 90 },
        },
      ],
    });
    const def = compileWorkflowDefinition({
      ...TEST_FIXTURE_DEFINITION,
      definition: json,
    });

    const result = run(
      atAguardar(),
      globalAction("SUSPEND", "s9", { motivo: "Negociação de acordo" }),
      def,
    );
    expect(result).toMatchObject({
      toNodeKey: "AGUARDAR",
      status: "PAUSED",
      nodeVisit: 1,
      context: { suspensao: { motivo: "Negociação de acordo" } },
    });
    expect(result.effects).toEqual([
      {
        effectKey: "on:global:SUSPEND:s9:revisar-suspensao",
        nodeKey: "AGUARDAR",
        nodeVisit: 1,
        origin: "TRANSITION",
        kind: "CREATE_REMINDER",
        params: { daysAfter: 90, title: "Revisar suspensão" },
      },
    ]);
  });
});
