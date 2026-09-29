import { describe, expect, it } from "vitest";
import { MAX_AUTO_STEPS } from "../engine/rules";
import { TEST_FIXTURE_DEFINITION_JSON } from "../templates/test-fixture";
import { validateWorkflowGraph } from "./graph-validator";
import { parseWorkflowGraph } from "./schema";

type Json = Record<string, unknown>;

/** Grafo mínimo válido: TASK A → END FIM. */
function baseGraph(): Json & { nodes: Json[] } {
  return {
    initialNode: "A",
    nodes: [
      {
        key: "A",
        type: "TASK",
        label: "A",
        boardColumn: "COL",
        task: { title: "Tarefa A" },
        transitions: [{ on: "TASK_COMPLETED", to: "FIM" }],
      },
      { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
    ],
  };
}

function issueCodes(json: unknown): string[] {
  const parsed = parseWorkflowGraph(json);
  if (!parsed.success) {
    throw new Error(`schema: ${JSON.stringify(parsed.issues)}`);
  }
  return validateWorkflowGraph(parsed.graph).map((issue) => issue.code);
}

const task = (key: string, to: string, extra: Json = {}): Json => ({
  key,
  type: "TASK",
  label: key,
  boardColumn: "COL",
  task: { title: key },
  transitions: [{ on: "TASK_COMPLETED", to }],
  ...extra,
});
const auto = (key: string, transitions: Json[]): Json => ({
  key,
  type: "AUTO",
  label: key,
  boardColumn: "COL",
  transitions,
});
const end = (key = "FIM"): Json => ({
  key,
  type: "END",
  label: key,
  boardColumn: "FIM",
});
/** `length` nós AUTO em fila (`P_1` … `P_n`), o último saindo para `next`. */
const autoRun = (prefix: string, length: number, next: string): Json[] =>
  Array.from({ length }, (_, i) =>
    auto(`${prefix}_${i + 1}`, [
      { on: "AUTO", to: i + 1 === length ? next : `${prefix}_${i + 2}` },
    ]),
  );

describe("graph-validator — estruturas válidas", () => {
  it("A. fixture de teste e grafo mínimo não têm nenhum problema", () => {
    expect(issueCodes(TEST_FIXTURE_DEFINITION_JSON)).toEqual([]);
    expect(issueCodes(baseGraph())).toEqual([]);
  });

  it("H. ciclo legítimo TASK/DECISION (volta para refazer) é permitido", () => {
    const graph = {
      initialNode: "ELABORAR",
      nodes: [
        task("ELABORAR", "REVISAR"),
        {
          key: "REVISAR",
          type: "DECISION",
          label: "Revisar",
          boardColumn: "COL",
          question: "Aprovada?",
          options: [
            { key: "SIM", label: "Sim", to: "FIM" },
            { key: "NAO", label: "Não", to: "ELABORAR" },
          ],
        },
        end(),
      ],
    };
    expect(issueCodes(graph)).toEqual([]);
  });

  it("nó só alcançável por transição global conta como alcançável (ex.: CANCELADO do fixture)", () => {
    const graph = baseGraph();
    graph.nodes.push(end("CANCELADO"));
    graph.globalTransitions = [
      {
        key: "CANCELAR",
        on: "GLOBAL_ACTION",
        action: "CANCEL",
        to: "CANCELADO",
      },
    ];
    expect(issueCodes(graph)).toEqual([]);
  });

  it("ciclo que passa por AUTO mas também por um nó que espera (TASK) é permitido", () => {
    const graph = {
      initialNode: "A",
      nodes: [
        task("A", "R"),
        auto("R", [
          { on: "AUTO", to: "FIM", when: { fact: "pronto", equals: true } },
          { on: "AUTO", to: "A" },
        ]),
        end(),
      ],
    };
    expect(issueCodes(graph)).toEqual([]);
  });
});

describe("graph-validator — estruturas inválidas", () => {
  it("B. nó inicial inexistente", () => {
    expect(issueCodes({ ...baseGraph(), initialNode: "NAO_EXISTE" })).toContain(
      "INITIAL_NODE_MISSING",
    );
  });

  it("C. destino inexistente — em transição, opção de DECISION e transição global", () => {
    const transition = baseGraph();
    transition.nodes[0] = task("A", "SUMIU");
    expect(issueCodes(transition)).toContain("UNKNOWN_TARGET");

    const option = {
      initialNode: "D",
      nodes: [
        {
          key: "D",
          type: "DECISION",
          label: "D",
          boardColumn: "COL",
          question: "?",
          options: [
            { key: "SIM", label: "Sim", to: "FIM" },
            { key: "NAO", label: "Não", to: "SUMIU" },
          ],
        },
        end(),
      ],
    };
    expect(issueCodes(option)).toContain("UNKNOWN_TARGET");

    const global = baseGraph();
    global.globalTransitions = [
      { key: "G", on: "GLOBAL_ACTION", action: "X", to: "SUMIU" },
    ];
    expect(issueCodes(global)).toContain("UNKNOWN_TARGET");
  });

  it("D. nó inalcançável é detectado", () => {
    const graph = baseGraph();
    graph.nodes.push(task("ORFAO", "FIM"));
    expect(issueCodes(graph)).toContain("UNREACHABLE_NODE");
  });

  it("E. END com saída é rejeitado", () => {
    const graph = baseGraph();
    graph.nodes[1] = {
      ...end(),
      transitions: [{ on: "TASK_COMPLETED", to: "A" }],
    };
    expect(issueCodes(graph)).toContain("END_HAS_TRANSITIONS");
  });

  it("F. AUTO sem saída — sem transições, ou só com transições condicionais", () => {
    const withoutExit = {
      initialNode: "A",
      nodes: [task("A", "R"), auto("R", []), end()],
    };
    expect(issueCodes(withoutExit)).toContain("NODE_WITHOUT_EXIT");

    const onlyGuarded = {
      initialNode: "A",
      nodes: [
        task("A", "R"),
        auto("R", [
          { on: "AUTO", to: "FIM", when: { fact: "x", exists: true } },
        ]),
        end(),
      ],
    };
    expect(issueCodes(onlyGuarded)).toContain("MISSING_FALLBACK");
  });

  it("G. ciclo formado só por AUTO é rejeitado (inclusive laço de um nó só)", () => {
    const cycle = {
      initialNode: "A",
      nodes: [
        task("A", "R1"),
        auto("R1", [
          { on: "AUTO", to: "FIM", when: { fact: "fim", equals: true } },
          { on: "AUTO", to: "R2" },
        ]),
        auto("R2", [{ on: "AUTO", to: "R1" }]),
        end(),
      ],
    };
    // Só AUTO_CYCLE: com ciclo, a medição de cadeia (AUTO_CHAIN_TOO_LONG)
    // nem roda — a profundidade seria infinita.
    expect(issueCodes(cycle)).toEqual(["AUTO_CYCLE"]);

    const selfLoop = {
      initialNode: "A",
      nodes: [
        task("A", "R"),
        auto("R", [
          { on: "AUTO", to: "FIM", when: { fact: "fim", equals: true } },
          { on: "AUTO", to: "R" },
        ]),
        end(),
      ],
    };
    expect(issueCodes(selfLoop)).toEqual(["AUTO_CYCLE"]);
  });

  describe(`cadeia AUTO acíclica (limite compartilhado MAX_AUTO_STEPS = ${MAX_AUTO_STEPS})`, () => {
    const chain = (length: number) => ({
      initialNode: "A",
      nodes: [task("A", "R_1"), ...autoRun("R", length, "FIM"), end()],
    });

    it(`1. ${MAX_AUTO_STEPS} AUTO seguidos é válido`, () => {
      expect(issueCodes(chain(MAX_AUTO_STEPS))).toEqual([]);
    });

    it(`2. ${MAX_AUTO_STEPS + 1} AUTO seguidos é AUTO_CHAIN_TOO_LONG, apontando o início da cadeia`, () => {
      const parsed = parseWorkflowGraph(chain(MAX_AUTO_STEPS + 1));
      if (!parsed.success) throw new Error("schema");
      expect(validateWorkflowGraph(parsed.graph)).toEqual([
        expect.objectContaining({
          code: "AUTO_CHAIN_TOO_LONG",
          nodeKey: "R_1",
        }),
      ]);
    });

    it("conta o pior caminho entre os guards (atalho condicional não salva a cadeia longa)", () => {
      const graph = {
        initialNode: "A",
        nodes: [
          task("A", "ROTEAR"),
          auto("ROTEAR", [
            { on: "AUTO", to: "FIM", when: { fact: "curto", equals: true } },
            { on: "AUTO", to: "R_1" },
          ]),
          ...autoRun("R", MAX_AUTO_STEPS, "FIM"),
          end(),
        ],
      };
      expect(issueCodes(graph)).toEqual(["AUTO_CHAIN_TOO_LONG"]);
    });

    it("4. TASK/WAIT/DECISION interrompem a cadeia: a contagem recomeça depois deles", () => {
      const graph = {
        initialNode: "A",
        nodes: [
          task("A", "R_1"),
          ...autoRun("R", MAX_AUTO_STEPS, "T"),
          task("T", "S_1"),
          ...autoRun("S", MAX_AUTO_STEPS, "W"),
          {
            key: "W",
            type: "WAIT",
            label: "W",
            boardColumn: "COL",
            transitions: [{ on: "DOMAIN_EVENT", event: "OK", to: "U_1" }],
          },
          ...autoRun("U", MAX_AUTO_STEPS, "D"),
          {
            key: "D",
            type: "DECISION",
            label: "D",
            boardColumn: "COL",
            question: "?",
            options: [{ key: "SIM", label: "Sim", to: "V_1" }],
          },
          ...autoRun("V", MAX_AUTO_STEPS, "FIM"),
          end(),
        ],
      };
      expect(issueCodes(graph)).toEqual([]);
    });
  });

  it("chave de nó repetida e nenhum END alcançável", () => {
    const duplicate = baseGraph();
    duplicate.nodes.push(task("A", "FIM"));
    expect(issueCodes(duplicate)).toContain("DUPLICATE_NODE_KEY");

    const noEnd = {
      initialNode: "A",
      nodes: [task("A", "B"), task("B", "A")],
    };
    expect(issueCodes(noEnd)).toContain("NO_REACHABLE_END");
  });

  it("gatilho incompatível com o tipo do nó, e campos fora do gatilho", () => {
    const wrongTrigger = baseGraph();
    wrongTrigger.nodes[0] = {
      ...task("A", "FIM"),
      transitions: [
        { on: "JUDICIAL_EVENT", event: "X", to: "FIM" },
        { on: "TASK_COMPLETED", to: "FIM" },
      ],
    };
    expect(issueCodes(wrongTrigger)).toContain(
      "TRANSITION_TRIGGER_NOT_ALLOWED",
    );

    const waitWithoutEvent = {
      initialNode: "W",
      nodes: [
        {
          key: "W",
          type: "WAIT",
          label: "W",
          boardColumn: "COL",
          transitions: [{ on: "JUDICIAL_EVENT", to: "FIM" }],
        },
        end(),
      ],
    };
    expect(issueCodes(waitWithoutEvent)).toContain(
      "TRANSITION_FIELD_NOT_ALLOWED",
    );
  });

  it("transição sombreada (nunca dispara) e TASK sem saída incondicional", () => {
    const shadowed = baseGraph();
    shadowed.nodes[0] = {
      ...task("A", "FIM"),
      transitions: [
        { on: "TASK_COMPLETED", to: "FIM" },
        { on: "TASK_COMPLETED", to: "A", when: { fact: "x", equals: 1 } },
      ],
    };
    const codes = issueCodes(shadowed);
    expect(codes).toContain("SHADOWED_TRANSITION");
    expect(codes).toContain("MISSING_FALLBACK");
  });

  it("DECISION: opção repetida e 'transitions' em vez de 'options'", () => {
    const graph = {
      initialNode: "D",
      nodes: [
        {
          key: "D",
          type: "DECISION",
          label: "D",
          boardColumn: "COL",
          question: "?",
          options: [
            { key: "SIM", label: "Sim", to: "FIM" },
            { key: "SIM", label: "Sim de novo", to: "FIM" },
          ],
          transitions: [{ on: "TASK_COMPLETED", to: "FIM" }],
        },
        end(),
      ],
    };
    const codes = issueCodes(graph);
    expect(codes).toContain("DUPLICATE_OPTION_KEY");
    expect(codes).toContain("DECISION_HAS_TRANSITIONS");
  });

  it("SUBFLOW sem SUBFLOW_ENDED não tem saída", () => {
    const graph = {
      initialNode: "S",
      nodes: [
        {
          key: "S",
          type: "SUBFLOW",
          label: "S",
          boardColumn: "COL",
          subflow: { definitionKey: "sub", subflowKey: "SUB" },
        },
        end(),
      ],
    };
    const codes = issueCodes(graph);
    expect(codes).toContain("NODE_WITHOUT_EXIT");
    expect(codes).toContain("NO_REACHABLE_END");
  });

  it("transições globais: chave repetida, action ausente, origem inexistente/END e sombreamento", () => {
    const graph = baseGraph();
    graph.globalTransitions = [
      { key: "G1", on: "GLOBAL_ACTION", action: "X", to: "FIM" },
      { key: "G1", on: "GLOBAL_ACTION", action: "X", to: "FIM" },
      { key: "G2", on: "GLOBAL_ACTION", to: "FIM" },
      {
        key: "G3",
        on: "GLOBAL_ACTION",
        action: "Y",
        from: ["SUMIU"],
        to: "FIM",
      },
      { key: "G4", on: "GLOBAL_ACTION", action: "Z", from: ["FIM"], to: "A" },
    ];
    const codes = issueCodes(graph);
    expect(codes).toEqual(
      expect.arrayContaining([
        "DUPLICATE_GLOBAL_KEY",
        "SHADOWED_TRANSITION",
        "TRANSITION_FIELD_NOT_ALLOWED",
        "UNKNOWN_FROM_NODE",
        "GLOBAL_FROM_END",
      ]),
    );
  });

  it("chave de efeito repetida na mesma lista", () => {
    const graph = baseGraph();
    graph.nodes[0] = {
      ...task("A", "FIM"),
      onEnter: [
        { kind: "CREATE_REMINDER", key: "r", title: "Um" },
        { kind: "CREATE_REMINDER", key: "r", title: "Dois" },
      ],
    };
    expect(issueCodes(graph)).toContain("DUPLICATE_EFFECT_KEY");
  });

  it("issue aponta o caminho no JSON", () => {
    const graph = baseGraph();
    graph.nodes[0] = task("A", "SUMIU");
    const parsed = parseWorkflowGraph(graph);
    if (!parsed.success) throw new Error("schema");
    expect(validateWorkflowGraph(parsed.graph)).toContainEqual(
      expect.objectContaining({
        code: "UNKNOWN_TARGET",
        nodeKey: "A",
        path: "nodes.0.transitions.0.to",
      }),
    );
  });
});

describe("graph-validator — lifecycle (SUSPEND/RESUME)", () => {
  const SUSPEND: Json = {
    key: "SUSPENDER",
    on: "GLOBAL_ACTION",
    action: "SUSPEND",
    lifecycle: "SUSPEND",
  };
  const RESUME: Json = {
    key: "RETOMAR",
    on: "GLOBAL_ACTION",
    action: "RESUME",
    lifecycle: "RESUME",
  };
  const CLOSE_WHEN_PAUSED: Json = {
    key: "CANCELAR",
    on: "GLOBAL_ACTION",
    action: "CANCEL",
    to: "CANCELADO",
    allowWhenPaused: true,
  };
  /** TASK A → FIM, END CANCELADO e as globais informadas. */
  const withGlobals = (...globals: Json[]) => {
    const graph = baseGraph();
    graph.nodes.push(end("CANCELADO"));
    graph.globalTransitions = globals;
    return graph;
  };

  it("SUSPEND + RESUME incondicional + encerramento allowWhenPaused → END é válido", () => {
    expect(issueCodes(withGlobals(SUSPEND, RESUME, CLOSE_WHEN_PAUSED))).toEqual(
      [],
    );
  });

  it("10. combinações incoerentes de lifecycle são detectadas", () => {
    const cases: [string, Json[], string][] = [
      [
        "lifecycle em evento",
        [
          SUSPEND,
          RESUME,
          {
            key: "X",
            on: "JUDICIAL_EVENT",
            event: "SUSPENSAO",
            lifecycle: "SUSPEND",
          },
        ],
        "INVALID_LIFECYCLE",
      ],
      [
        "lifecycle que muda de nó",
        [{ ...SUSPEND, to: "A" }, RESUME],
        "INVALID_LIFECYCLE",
      ],
      [
        "global sem to nem lifecycle",
        [{ key: "X", on: "GLOBAL_ACTION", action: "X" }],
        "TRANSITION_FIELD_NOT_ALLOWED",
      ],
      [
        "allowWhenPaused em lifecycle",
        [{ ...SUSPEND, allowWhenPaused: true }, RESUME],
        "INVALID_LIFECYCLE",
      ],
      [
        "allowWhenPaused para nó de trabalho",
        [SUSPEND, RESUME, { ...CLOSE_WHEN_PAUSED, to: "A" }],
        "INVALID_LIFECYCLE",
      ],
      [
        "allowWhenPaused em evento",
        [
          SUSPEND,
          RESUME,
          {
            key: "X",
            on: "JUDICIAL_EVENT",
            event: "E",
            to: "CANCELADO",
            allowWhenPaused: true,
          },
        ],
        "INVALID_LIFECYCLE",
      ],
      ["SUSPEND sem RESUME", [SUSPEND], "SUSPEND_WITHOUT_RESUME"],
      [
        "RESUME só condicional",
        [SUSPEND, { ...RESUME, when: { fact: "ok", equals: true } }],
        "SUSPEND_WITHOUT_RESUME",
      ],
      [
        "RESUME só de alguns nós",
        [SUSPEND, { ...RESUME, from: ["A"] }],
        "SUSPEND_WITHOUT_RESUME",
      ],
      ["RESUME sem SUSPEND", [RESUME], "INVALID_LIFECYCLE"],
      ["allowWhenPaused sem SUSPEND", [CLOSE_WHEN_PAUSED], "INVALID_LIFECYCLE"],
    ];
    for (const [label, globals, code] of cases) {
      expect(issueCodes(withGlobals(...globals)), label).toContain(code);
    }
  });

  it("schema: ação de lifecycle fora do vocabulário é rejeitada", () => {
    expect(
      parseWorkflowGraph(withGlobals({ ...SUSPEND, lifecycle: "CLOSE" }))
        .success,
    ).toBe(false);
  });

  it("sombreamento considera o status: global só-ACTIVE não esconde a mesma ação liberada em PAUSED (o inverso, sim)", () => {
    const activeOnly = { ...CLOSE_WHEN_PAUSED, allowWhenPaused: undefined };
    expect(
      issueCodes(
        withGlobals(SUSPEND, RESUME, activeOnly, {
          ...CLOSE_WHEN_PAUSED,
          key: "CANCELAR_2",
        }),
      ),
    ).toEqual([]);
    expect(
      issueCodes(
        withGlobals(SUSPEND, RESUME, CLOSE_WHEN_PAUSED, {
          ...activeOnly,
          key: "CANCELAR_2",
        }),
      ),
    ).toContain("SHADOWED_TRANSITION");
  });
});
