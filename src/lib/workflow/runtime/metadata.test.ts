import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../definition/compile";
import { decide } from "../engine/decide";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignalInput } from "../engine/signals";
import {
  initialWorkflowState,
  type DecisionResult,
  type WorkflowState,
} from "../engine/types";
import { TEST_FIXTURE_DEFINITION } from "../templates/test-fixture";
import {
  WORKFLOW_PAYLOAD_KEY,
  buildTransitionPayload,
  readTransitionMetadata,
  reconstructVisits,
} from "./metadata";
import { computeSignalHash, normalizeSignal } from "./signal-hash";

const definition = compileWorkflowDefinition(TEST_FIXTURE_DEFINITION);
const NOW = new Date("2026-09-29T12:00:00.000Z");

/** Simula o que o runtime grava: uma linha por passo, com metadados. */
function historyOf(signals: ((s: WorkflowState) => WorkflowSignalInput)[]) {
  let state = initialWorkflowState({ prioridade: "ALTA" });
  const rows: { toNodeKey: string; payload: unknown }[] = [];
  let last: DecisionResult | null = null;
  for (const build of signals) {
    const signal = normalizeSignal(build(state));
    const result = decide({ definition, state, signal, now: NOW });
    for (const step of result.steps) {
      rows.push({
        toNodeKey: step.toNodeKey,
        payload: buildTransitionPayload({
          step,
          rootSignal: signal,
          signalHash: computeSignalHash(signal),
          definitionId: 1,
        }),
      });
    }
    state = {
      ...state,
      status: result.status,
      currentNodeKey: result.toNodeKey,
      boardColumn: result.boardColumn,
      nodeVisit: result.nodeVisit,
      visits: result.visits,
      context: result.context,
      lockVersion: result.lockVersion,
    };
    last = result;
  }
  return { rows, state, last: last! };
}

const start = (): WorkflowSignalInput => ({
  type: "START",
  signalKey: "start",
  source: "SYSTEM",
});
const taskDone =
  (id: number) =>
  (s: WorkflowState): WorkflowSignalInput => ({
    type: "TASK_COMPLETED",
    signalKey: workflowKeys.taskCompleted(id),
    taskRef: workflowKeys.taskRef(s.currentNodeKey!, s.nodeVisit),
    source: "USER",
  });
const answer =
  (optionKey: string) =>
  (s: WorkflowState): WorkflowSignalInput => ({
    type: "DECISION_ANSWERED",
    signalKey: workflowKeys.decision(s.currentNodeKey!, s.nodeVisit),
    nodeKey: s.currentNodeKey!,
    nodeVisit: s.nodeVisit,
    optionKey,
    source: "USER",
  });
const global = (action: string) => (): WorkflowSignalInput => ({
  type: "GLOBAL_ACTION",
  signalKey: workflowKeys.globalAction(action, action.toLowerCase()),
  action,
  source: "USER",
});

describe("metadados de WorkflowTransition.payload", () => {
  it("passo raiz leva signalHash e campos do sinal; passos AUTO não repetem", () => {
    const { rows } = historyOf([start, taskDone(1), answer("SIM")]);
    const metas = rows.map((row) => readTransitionMetadata(row.payload)!);
    const decisionSteps = metas.slice(2);
    expect(decisionSteps.map((m) => [m.stepIndex, m.transitionRef])).toEqual([
      [0, "node:AVALIAR/option:SIM"],
      [1, "node:ROTEAR/t:0"],
      [2, "node:MARCAR_URGENTE/t:0"],
    ]);
    expect(decisionSteps[0]).toMatchObject({
      schemaVersion: 1,
      rootSignalKey: "decision:AVALIAR:1",
      signalHash: expect.stringMatching(/^sha256:/),
      enteredNode: true,
      lifecycle: null,
      definitionId: 1,
      // type/signalKey/source/optionKey já estão nas colunas da linha.
      signal: { nodeKey: "AVALIAR", nodeVisit: 1 },
      startRequestHash: null,
    });
    for (const auto of decisionSteps.slice(1)) {
      expect(auto).toMatchObject({
        rootSignalKey: "decision:AVALIAR:1",
        signalHash: null,
        signal: null,
        startRequestHash: null,
      });
    }
    expect(decisionSteps[2].contextPatch).toEqual([
      { op: "SET", path: "urgente", value: true },
    ]);
  });

  it("payload do sinal fica ao lado do namespace reservado, só no passo raiz", () => {
    const signal = normalizeSignal({
      type: "DOMAIN_EVENT",
      signalKey: "domain:X:1",
      eventType: "X",
      payload: { __workflow: "tentativa de colisão", data: "2026-10-01" },
      source: "SYSTEM",
    });
    const payload = buildTransitionPayload({
      step: {
        index: 0,
        signalType: "DOMAIN_EVENT",
        signalKey: "domain:X:1",
        source: "SYSTEM",
        actorId: null,
        fromNodeKey: "A",
        toNodeKey: "B",
        toNodeVisit: 1,
        transitionRef: "node:A/t:0",
        optionKey: null,
        otherText: null,
        note: null,
        lifecycle: null,
        contextPatch: [],
        effects: [],
      },
      rootSignal: signal,
      signalHash: "sha256:x",
      definitionId: 3,
    });
    expect(payload.signalPayload).toEqual({
      __workflow: "tentativa de colisão",
      data: "2026-10-01",
    });
    expect(readTransitionMetadata(payload)?.signal).not.toHaveProperty(
      "payload",
    );
  });

  it("nada é gravado duas vezes: campo do sinal com coluna idêntica sai de __workflow.signal; divergente fica", () => {
    const signal = normalizeSignal({
      type: "DECISION_ANSWERED",
      signalKey: "decision:AVALIAR:1",
      nodeKey: "AVALIAR",
      nodeVisit: 1,
      optionKey: "SIM",
      // Opção SIM não aceita texto: o motor grava otherText = null na coluna.
      otherText: "texto ignorado pelo motor",
      source: "USER",
      actorId: 7,
      payload: { origem: "tela" },
    });
    const payload = buildTransitionPayload({
      step: {
        index: 0,
        signalType: "DECISION_ANSWERED",
        signalKey: "decision:AVALIAR:1",
        source: "USER",
        actorId: 7,
        fromNodeKey: "AVALIAR",
        toNodeKey: "ROTEAR",
        toNodeVisit: 1,
        transitionRef: "node:AVALIAR/option:SIM",
        optionKey: "SIM",
        otherText: null,
        note: null,
        lifecycle: null,
        contextPatch: [],
        effects: [],
      },
      rootSignal: signal,
      signalHash: "sha256:x",
      definitionId: 3,
      startRequestHash: "sha256:start",
    });
    expect(readTransitionMetadata(payload)).toMatchObject({
      signal: {
        nodeKey: "AVALIAR",
        nodeVisit: 1,
        otherText: "texto ignorado pelo motor",
      },
      startRequestHash: "sha256:start",
    });
    // O payload de negócio aparece uma única vez na linha.
    expect(JSON.stringify(payload).split('"origem"')).toHaveLength(2);
  });

  it("linha gravada antes de startRequestHash existir continua legível (null)", () => {
    const { rows } = historyOf([start]);
    const legacy = structuredClone(rows[0].payload) as Record<
      string,
      Record<string, unknown>
    >;
    delete legacy[WORKFLOW_PAYLOAD_KEY].startRequestHash;
    expect(readTransitionMetadata(legacy)).toMatchObject({
      stepIndex: 0,
      startRequestHash: null,
    });
  });

  it("SUSPEND/RESUME: enteredNode = false e a visita atual (não nova)", () => {
    const { rows } = historyOf([
      start,
      taskDone(1),
      answer("NAO"),
      global("SUSPEND"),
      global("RESUME"),
    ]);
    const [suspend, resume] = rows
      .slice(-2)
      .map((row) => readTransitionMetadata(row.payload)!);
    expect(suspend).toMatchObject({
      lifecycle: "SUSPEND",
      enteredNode: false,
      toNodeVisit: 2,
    });
    expect(resume).toMatchObject({
      lifecycle: "RESUME",
      enteredNode: false,
      toNodeVisit: 2,
    });
  });

  it("metadado ausente ou fora do formato ⇒ null", () => {
    expect(readTransitionMetadata(null)).toBeNull();
    expect(readTransitionMetadata({ algo: 1 })).toBeNull();
    expect(
      readTransitionMetadata({
        [WORKFLOW_PAYLOAD_KEY]: { schemaVersion: 99 },
      }),
    ).toBeNull();
  });
});

describe("reconstructVisits", () => {
  it("usa max(toNodeVisit) dos passos que ENTRARAM no nó — nunca COUNT(toNodeKey)", () => {
    const { rows, state } = historyOf([
      start,
      taskDone(1),
      answer("NAO"),
      global("SUSPEND"),
      global("RESUME"),
    ]);
    const countColetar = rows.filter((r) => r.toNodeKey === "COLETAR").length;
    expect(countColetar).toBe(4); // START, NAO, SUSPEND, RESUME
    expect(reconstructVisits(rows)).toEqual({ COLETAR: 2, AVALIAR: 1 });
    expect(reconstructVisits(rows)).toEqual(state.visits);
  });

  it("bate com o mapa do motor num percurso com laço e cadeia AUTO", () => {
    const { rows, state } = historyOf([
      start,
      taskDone(1),
      answer("NAO"),
      taskDone(2),
      answer("SIM"),
    ]);
    expect(reconstructVisits(rows)).toEqual(state.visits);
    expect(state.visits).toMatchObject({
      COLETAR: 2,
      AVALIAR: 2,
      ROTEAR: 1,
      MARCAR_URGENTE: 1,
      AGUARDAR: 1,
    });
  });

  it("ordem das linhas não importa (é máximo, não contagem)", () => {
    const { rows, state } = historyOf([start, taskDone(1), answer("NAO")]);
    expect(reconstructVisits([...rows].reverse())).toEqual(state.visits);
  });

  it("linha sem metadados ⇒ STATE_INCONSISTENT (não chuta visita)", () => {
    expect(() =>
      reconstructVisits([{ id: 9, toNodeKey: "A", payload: { x: 1 } }]),
    ).toThrowError(expect.objectContaining({ code: "STATE_INCONSISTENT" }));
  });
});
