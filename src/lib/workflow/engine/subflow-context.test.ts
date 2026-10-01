/**
 * Contexto inicial de subfluxo (`subflow.context`) — motor puro. O filho
 * recebe SÓ o que a definition declara, resolvido no momento do spawn (mesma
 * DSL/infra de `context` das transições), num objeto novo e independente.
 */
import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../definition/compile";
import { parseWorkflowGraph } from "../definition/schema";
import type { JsonObject } from "../definition/types";
import { decide } from "./decide";
import type { WorkflowSignalInput } from "./signals";
import type { RequestedEffect, WorkflowState } from "./types";

const NOW = new Date("2026-09-29T12:00:00.000Z");
type Json = Record<string, unknown>;

const PARENT_CONTEXT: JsonObject = {
  cliente: { id: 7, nome: "Fulana" },
  segredo: { nota: "não pode vazar para o filho" },
};

/** Raiz: evento PERICIA dispara dois filhos ("dispara e segue") com o mesmo
 * `context`; evento EXAME entra num nó SUBFLOW (aguarda). */
function graph(spawnContext: Json[], nodeContext?: Json[]): Json {
  const spawn = (key: string) => ({
    kind: "SPAWN_SUBFLOW",
    key,
    subflow: {
      definitionKey: "fixture-filho",
      subflowKey: "PERICIA",
      context: spawnContext,
    },
  });
  return {
    initialNode: "AGUARDAR",
    nodes: [
      {
        key: "AGUARDAR",
        type: "WAIT",
        label: "Aguardar",
        boardColumn: "COL",
        transitions: [
          {
            on: "DOMAIN_EVENT",
            event: "PERICIA",
            to: "AGUARDAR",
            effects: [spawn("primeira"), spawn("segunda")],
          },
          {
            on: "DOMAIN_EVENT",
            event: "EXAME",
            to: "EXAME",
            context: [
              {
                op: "SET",
                path: "exame.pedidoEm",
                value: { $fact: "$signal.payload.data" },
              },
            ],
          },
          { on: "DOMAIN_EVENT", event: "FIM", to: "FIM" },
        ],
      },
      {
        key: "EXAME",
        type: "SUBFLOW",
        label: "Exame",
        boardColumn: "COL",
        subflow: {
          definitionKey: "fixture-filho",
          subflowKey: "EXAME",
          ...(nodeContext && { context: nodeContext }),
        },
        transitions: [{ on: "SUBFLOW_ENDED", to: "AGUARDAR" }],
      },
      { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
    ],
  };
}

const compile = (definition: Json) =>
  compileWorkflowDefinition({
    key: "fixture-contexto",
    version: 1,
    engineVersion: 1,
    definition,
  });

function atAguardar(context: JsonObject = PARENT_CONTEXT): WorkflowState {
  return {
    status: "ACTIVE",
    currentNodeKey: "AGUARDAR",
    boardColumn: "COL",
    nodeVisit: 1,
    visits: { AGUARDAR: 1 },
    context,
    lockVersion: 1,
  };
}

const event = (
  eventType: string,
  payload: JsonObject,
): WorkflowSignalInput => ({
  type: "DOMAIN_EVENT",
  signalKey: `domain:${eventType}:1`,
  eventType,
  payload,
  source: "SYSTEM",
});

type Spawn = Extract<RequestedEffect, { kind: "SPAWN_SUBFLOW" }>;
function spawnsOf(
  definition: Json,
  signal: WorkflowSignalInput,
  state = atAguardar(),
): Spawn[] {
  const result = decide({
    definition: compile(definition),
    state,
    signal,
    now: NOW,
  });
  return result.effects.filter(
    (effect): effect is Spawn => effect.kind === "SPAWN_SUBFLOW",
  );
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const PERICIA = event("PERICIA", { tipo: "MEDICA", data: "2026-10-15" });

describe("subflow.context — SPAWN_SUBFLOW declarado", () => {
  it("1. literal chega ao filho (e o escopo é o da transição: $node = nó de origem)", () => {
    const [spawn] = spawnsOf(
      graph([
        { op: "SET", path: "pericia.origem", value: "EVENTO" },
        { op: "SET", path: "pericia.pedidaNo", value: { $fact: "$node.key" } },
      ]),
      PERICIA,
    );
    expect(spawn.params).toMatchObject({
      waitForEnd: false,
      context: { pericia: { origem: "EVENTO", pedidaNo: "AGUARDAR" } },
    });
  });

  it("2. fato do sinal é resolvido no momento do spawn; fato ausente vira null", () => {
    const [spawn] = spawnsOf(
      graph([
        {
          op: "SET",
          path: "pericia.tipo",
          value: { $fact: "$signal.payload.tipo" },
        },
        {
          op: "SET",
          path: "pericia.data",
          value: { $fact: "$signal.payload.data" },
        },
        {
          op: "SET",
          path: "pericia.perito",
          value: { $fact: "$signal.payload.perito" },
        },
      ]),
      PERICIA,
    );
    expect(spawn.params.context).toEqual({
      pericia: { tipo: "MEDICA", data: "2026-10-15", perito: null },
    });
  });

  it("3/4. fato do contexto do pai só passa quando declarado — o resto não aparece", () => {
    const [spawn] = spawnsOf(
      graph([
        { op: "SET", path: "cliente.id", value: { $fact: "cliente.id" } },
      ]),
      PERICIA,
    );
    // Exatamente o declarado: nem cliente.nome, nem segredo.
    expect(spawn.params.context).toEqual({ cliente: { id: 7 } });
  });

  it("5. o contexto do pai não é mutado (nem o sinal); o do filho é outro objeto", () => {
    const parent = deepFreeze(structuredClone(PARENT_CONTEXT));
    const signal = deepFreeze(structuredClone(PERICIA));
    const definition = graph([
      { op: "SET", path: "cliente", value: { $fact: "cliente" } },
    ]);
    const result = decide({
      definition: compile(definition),
      state: atAguardar(parent),
      signal,
      now: NOW,
    });
    const spawn = result.effects.find(
      (effect): effect is Spawn => effect.kind === "SPAWN_SUBFLOW",
    )!;
    expect(result.context).toEqual(PARENT_CONTEXT);
    expect(spawn.params.context).toEqual({ cliente: PARENT_CONTEXT.cliente });

    // Mexer no contexto do filho não alcança o pai (cópia profunda).
    (spawn.params.context.cliente as JsonObject).nome = "outra";
    expect(parent).toEqual(PARENT_CONTEXT);
    expect(result.context).toEqual(PARENT_CONTEXT);
  });

  it("6. dois filhos do mesmo passo recebem objetos independentes", () => {
    const [first, second] = spawnsOf(
      graph([
        { op: "SET", path: "cliente", value: { $fact: "cliente" } },
        {
          op: "SET",
          path: "pericia.tipo",
          value: { $fact: "$signal.payload.tipo" },
        },
      ]),
      PERICIA,
    );
    expect(first.params.context).toEqual(second.params.context);
    expect(first.params.context).not.toBe(second.params.context);
    expect(first.params.context.cliente).not.toBe(
      second.params.context.cliente,
    );

    (first.params.context.pericia as JsonObject).tipo = "ALTERADO";
    expect(second.params.context).toMatchObject({
      pericia: { tipo: "MEDICA" },
    });
  });

  it("é determinístico: mesma entrada ⇒ mesmo contexto", () => {
    const definition = graph([
      {
        op: "SET",
        path: "pericia.tipo",
        value: { $fact: "$signal.payload.tipo" },
      },
    ]);
    expect(spawnsOf(definition, PERICIA)).toEqual(
      spawnsOf(definition, PERICIA),
    );
  });
});

describe("subflow.context — nó SUBFLOW (aguarda)", () => {
  it("8. o nó SUBFLOW também aceita context, no escopo de ENTRADA (patch da transição já aplicado)", () => {
    const [spawn] = spawnsOf(
      graph(
        [],
        [
          {
            op: "SET",
            path: "exame.pedidoEm",
            value: { $fact: "exame.pedidoEm" },
          },
          { op: "SET", path: "exame.visita", value: { $fact: "$node.visit" } },
          { op: "SET", path: "cliente.id", value: { $fact: "cliente.id" } },
        ],
      ),
      event("EXAME", { data: "2026-11-02" }),
    );
    expect(spawn.params).toMatchObject({
      subflowKey: "EXAME",
      waitForEnd: true,
      context: {
        exame: { pedidoEm: "2026-11-02", visita: 1 },
        cliente: { id: 7 },
      },
    });
  });

  it("sem context declarado o filho continua nascendo com {} (compatível)", () => {
    const [spawn] = spawnsOf(graph([]), event("EXAME", { data: "2026-11-02" }));
    expect(spawn.params.context).toEqual({});
  });
});

describe("subflow.context — validação da definition", () => {
  it("7. caminho perigoso (no destino ou no $fact) é recusado na definition", () => {
    const dangerous: Json[][] = [
      [{ op: "SET", path: "__proto__.x", value: 1 }],
      [{ op: "SET", path: "pericia.constructor", value: 1 }],
      [
        {
          op: "SET",
          path: "x",
          value: { $fact: "$signal.__proto__.polluted" },
        },
      ],
      [{ op: "SET", path: "x", value: { $fact: "cliente.prototype" } }],
    ];
    for (const context of dangerous) {
      const parsed = parseWorkflowGraph(graph(context));
      expect(parsed.success, JSON.stringify(context)).toBe(false);
      expect(() => compile(graph(context))).toThrowError(
        expect.objectContaining({ code: "INVALID_SCHEMA" }),
      );
    }
  });

  it("só SET é aceito (UNSET não faz sentido num objeto novo) e o formato é estrito", () => {
    for (const context of [
      [{ op: "UNSET", path: "x" }],
      [{ op: "SET", path: "x", value: 1, extra: true }],
    ]) {
      expect(parseWorkflowGraph(graph(context)).success).toBe(false);
    }
  });
});
