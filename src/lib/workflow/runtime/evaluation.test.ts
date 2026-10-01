import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../definition/compile";
import {
  WorkflowAutoLoopError,
  WorkflowDefinitionError,
  WorkflowSignalNotAcceptedError,
} from "../engine/errors";
import { decide } from "../engine/decide";
import { initialWorkflowState, type WorkflowState } from "../engine/types";
import { TEST_FIXTURE_DEFINITION } from "../templates/test-fixture";
import {
  classifyEvaluationError,
  evaluateSignal,
  type Evaluation,
} from "./evaluation";
import {
  chooseJudicialEventTarget,
  type CandidateEvaluation,
} from "./judicial-events";
import { normalizeSignal } from "./signal-hash";

const definition = compileWorkflowDefinition(TEST_FIXTURE_DEFINITION);
const NOW = new Date("2026-09-29T12:00:00.000Z");

const judicial = (eventType: string) =>
  normalizeSignal({
    type: "JUDICIAL_EVENT",
    signalKey: "event:1",
    eventType,
    source: "API",
  });

function started(): WorkflowState {
  const result = decide({
    definition,
    state: initialWorkflowState(),
    signal: { type: "START", signalKey: "start", source: "SYSTEM" },
    now: NOW,
  });
  return {
    ...initialWorkflowState(),
    currentNodeKey: result.toNodeKey,
    boardColumn: result.boardColumn,
    nodeVisit: result.nodeVisit,
    visits: result.visits,
    lockVersion: result.lockVersion,
  };
}

describe("classificação de erros na avaliação", () => {
  it("rejeição de sinal é resposta normal (vira revisão), não erro", () => {
    const rejection = new WorkflowSignalNotAcceptedError(
      "INSTANCE_PAUSED",
      "suspenso",
    );
    expect(classifyEvaluationError(rejection)).toEqual({
      accepted: false,
      code: "INSTANCE_PAUSED",
      message: "suspenso",
    });
  });

  it("definition inválida, laço AUTO ou falha inesperada NÃO são mascarados", () => {
    for (const error of [
      new WorkflowDefinitionError("definition quebrada"),
      new WorkflowAutoLoopError("laço"),
      new Error("conexão perdida"),
    ]) {
      expect(() => classifyEvaluationError(error)).toThrow(error);
    }
  });

  it("evaluateSignal só roda o motor puro: aceito/não aceito, estado intocado", () => {
    const state = started(); // COLETAR (TASK)
    const snapshot = structuredClone(state);
    expect(
      evaluateSignal({
        definition,
        state,
        signal: judicial("DECISAO_FINAL"),
        now: NOW,
      }),
    ).toMatchObject({ accepted: false, code: "NOT_ACCEPTED" });
    expect(
      evaluateSignal({
        definition,
        state: { ...state, status: "PAUSED" },
        signal: judicial("DECISAO_FINAL"),
        now: NOW,
      }),
    ).toMatchObject({ accepted: false, code: "INSTANCE_PAUSED" });
    expect(state).toEqual(snapshot);
  });
});

describe("chooseJudicialEventTarget — seleção de destino do JudicialEvent", () => {
  const accepted: Evaluation = { accepted: true, toNodeKey: "X" };
  const rejected: Evaluation = {
    accepted: false,
    code: "NOT_ACCEPTED",
    message: "",
  };
  const paused: Evaluation = {
    accepted: false,
    code: "INSTANCE_PAUSED",
    message: "",
  };
  const cand = (
    instanceId: number,
    evaluation: Evaluation,
    extra: Partial<CandidateEvaluation> = {},
  ): CandidateEvaluation => ({
    instanceId,
    role: "CHILD",
    status: "ACTIVE",
    lockVersion: 1,
    evaluation,
    pausedAncestorId: null,
    pausedMatch: false,
    ...extra,
  });
  const root = (evaluation: Evaluation, extra = {}) =>
    cand(1, evaluation, { role: "ROOT", ...extra });

  it("sem workflow no processo ⇒ NO_WORKFLOW (evento fica RECEIVED)", () => {
    expect(chooseJudicialEventTarget([], null, "LAUDO")).toEqual({
      kind: "NO_WORKFLOW",
    });
  });

  it("exatamente uma filha aceita ⇒ aplica nela (mesmo que a raiz também aceite)", () => {
    const child = cand(10, accepted);
    expect(
      chooseJudicialEventTarget(
        [child, cand(11, rejected)],
        root(accepted),
        "LAUDO",
      ),
    ).toEqual({ kind: "APPLY", candidate: child });
  });

  it("duas filhas aceitam ⇒ REVIEW AMBIGUOUS (nunca escolhe)", () => {
    expect(
      chooseJudicialEventTarget(
        [cand(10, accepted), cand(11, accepted)],
        root(accepted),
        "LAUDO",
      ),
    ).toEqual({
      kind: "REVIEW",
      reason: "AMBIGUOUS: subfluxos #10, #11 aceitam LAUDO.",
    });
  });

  it("filha suspensa que aceitaria ⇒ REVIEW PAUSED; o evento não é desviado para a raiz", () => {
    const choice = chooseJudicialEventTarget(
      [cand(10, paused, { status: "PAUSED", pausedMatch: true })],
      root(accepted),
      "LAUDO",
    );
    expect(choice).toMatchObject({
      kind: "REVIEW",
      reason: expect.stringMatching(/^PAUSED: subfluxo #10/),
    });
  });

  it("filha ACTIVE com ancestral suspenso conta como suspensa ⇒ REVIEW PAUSED, sem desviar o evento", () => {
    const choice = chooseJudicialEventTarget(
      [
        cand(10, paused, { pausedAncestorId: 1, pausedMatch: true }),
        cand(11, rejected),
      ],
      root(accepted),
      "LAUDO",
    );
    expect(choice).toEqual({
      kind: "REVIEW",
      reason:
        "PAUSED: subfluxo #10 está suspenso (caso #1 suspenso) e aceitaria LAUDO.",
    });
  });

  it("nenhuma filha aceita ⇒ raiz: aceita = aplica; suspensa = REVIEW PAUSED; senão REVIEW NOT_ACCEPTED", () => {
    const children = [cand(10, rejected)];
    expect(
      chooseJudicialEventTarget(children, root(accepted), "ACORDO"),
    ).toMatchObject({ kind: "APPLY", candidate: { instanceId: 1 } });
    expect(
      chooseJudicialEventTarget(
        children,
        root(paused, { status: "PAUSED", pausedMatch: true }),
        "ACORDO",
      ),
    ).toMatchObject({
      kind: "REVIEW",
      reason: expect.stringMatching(/^PAUSED/),
    });
    expect(
      chooseJudicialEventTarget(children, root(rejected), "SENTENCA"),
    ).toEqual({
      kind: "REVIEW",
      reason:
        "NOT_ACCEPTED: nenhum workflow aceita SENTENCA (#10 NOT_ACCEPTED, #1 NOT_ACCEPTED).",
    });
  });
});
