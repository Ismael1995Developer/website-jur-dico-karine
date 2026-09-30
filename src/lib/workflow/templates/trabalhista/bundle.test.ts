import { describe, expect, it } from "vitest";
import { compileWorkflowDefinition } from "../../definition/compile";
import { validateWorkflowGraph } from "../../definition/graph-validator";
import {
  parseWorkflowGraph,
  type WorkflowGraph,
  type WorkflowNode,
} from "../../definition/schema";
import { computeDefinitionChecksum } from "../../definition/versioning";
import {
  AUDIENCIA_RESULTADOS,
  CAPABILITIES,
  DOMAIN_EVENTS,
  JUDICIAL_EVENTS,
  JUDICIAL_EVENTS_FOR_TRIAGE,
  PERICIA_TIPOS,
  PROCESS_STATUS_ON_CLOSE,
  RECURSO_TIPOS,
  ROOT_BOARD_COLUMNS,
  ROOT_CLOSE_REASONS,
  SUBFLOW_BOARD_COLUMNS,
  TRABALHISTA_BUNDLE,
  collectBundleUsage,
  validateTrabalhistaBundle,
  type BundleIssueCode,
  type WorkflowBundle,
} from ".";
import { subflowRefsOf } from "./bundle-validator";

type Json = Record<string, unknown>;

const graphs = Object.fromEntries(
  TRABALHISTA_BUNDLE.definitions.map((def) => {
    const parsed = parseWorkflowGraph(def.definition);
    if (!parsed.success) throw new Error(`${def.key} fora do schema`);
    return [def.key, parsed.graph];
  }),
) as Record<"trabalhista" | "pericia" | "recurso" | "audiencia", WorkflowGraph>;

const nodeOf = (key: keyof typeof graphs, nodeKey: string) =>
  graphs[key].nodes.find((node) => node.key === nodeKey)!;

/** Cópia profunda do bundle com um ajuste no JSON de uma definition. */
function mutate(
  definitionKey: string,
  change: (graph: { nodes: Json[]; globalTransitions: Json[] }) => void,
): WorkflowBundle {
  const bundle = structuredClone(TRABALHISTA_BUNDLE) as WorkflowBundle;
  const def = bundle.definitions.find((d) => d.key === definitionKey)!;
  change(def.definition as { nodes: Json[]; globalTransitions: Json[] });
  return bundle;
}

const codes = (bundle: WorkflowBundle): BundleIssueCode[] =>
  validateTrabalhistaBundle(bundle).map((issue) => issue.code);

describe("bundle Trabalhista v1 — identidade e compilação", () => {
  it("quatro definitions, todas v1 / engineVersion 1, keys fixas", () => {
    expect(
      TRABALHISTA_BUNDLE.definitions.map((d) => [
        d.key,
        d.version,
        d.engineVersion,
      ]),
    ).toEqual([
      ["trabalhista", 1, 1],
      ["pericia", 1, 1],
      ["recurso", 1, 1],
      ["audiencia", 1, 1],
    ]);
    expect(TRABALHISTA_BUNDLE).toMatchObject({
      version: 1,
      rootKey: "trabalhista",
    });
  });

  it("todas compilam (schema + grafo) e o graph-validator não aponta nada", () => {
    for (const def of TRABALHISTA_BUNDLE.definitions) {
      expect(() => compileWorkflowDefinition(def), def.key).not.toThrow();
      expect(
        validateWorkflowGraph(graphs[def.key as keyof typeof graphs]),
      ).toEqual([]);
    }
  });

  it("bundle-validator aprova o bundle", () => {
    expect(validateTrabalhistaBundle()).toEqual([]);
  });

  it("checksum determinístico: estável, independe da ordem das chaves e muda com o conteúdo", () => {
    const reorder = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(reorder)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value)
                .reverse()
                .map(([k, v]) => [k, reorder(v)]),
            )
          : value;
    const checksums = TRABALHISTA_BUNDLE.definitions.map((def) => {
      const checksum = computeDefinitionChecksum(def.definition);
      expect(computeDefinitionChecksum(def.definition)).toBe(checksum);
      expect(
        computeDefinitionChecksum(JSON.parse(JSON.stringify(def.definition))),
      ).toBe(checksum);
      expect(computeDefinitionChecksum(reorder(def.definition))).toBe(checksum);
      expect(checksum).toMatch(/^sha256:[0-9a-f]{64}$/);
      return checksum;
    });
    expect(new Set(checksums).size).toBe(4);
  });

  it("referências de subfluxo: só a raiz dispara, sempre para keys do bundle", () => {
    const refs = (key: keyof typeof graphs) =>
      [
        ...new Set(
          subflowRefsOf(graphs[key]).map(
            (r) => `${r.definitionKey}:${r.subflowKey}`,
          ),
        ),
      ].sort();
    expect(refs("trabalhista")).toEqual([
      "audiencia:AUDIENCIA",
      "pericia:PERICIA",
      "recurso:RECURSO",
    ]);
    for (const key of ["pericia", "recurso", "audiencia"] as const) {
      expect(refs(key)).toEqual([]);
    }
  });
});

describe("bundle Trabalhista v1 — catálogos, colunas e regras de produto", () => {
  it("catálogos honestos: tudo o que está no catálogo é usado, e vice-versa", () => {
    const usage = collectBundleUsage(TRABALHISTA_BUNDLE);
    expect([...usage.capabilities].sort()).toEqual([...CAPABILITIES].sort());
    expect([...usage.judicialEvents].sort()).toEqual(
      [...JUDICIAL_EVENTS].sort(),
    );
    expect([...usage.domainEvents].sort()).toEqual([...DOMAIN_EVENTS].sort());
    for (const triage of JUDICIAL_EVENTS_FOR_TRIAGE) {
      expect(usage.judicialEvents.has(triage), triage).toBe(false);
    }
  });

  it("colunas: a raiz usa exatamente as 9 colunas; cada subfluxo usa a sua", () => {
    const columns = (key: keyof typeof graphs) =>
      new Set(graphs[key].nodes.map((node) => node.boardColumn));
    expect([...columns("trabalhista")].sort()).toEqual(
      [...ROOT_BOARD_COLUMNS].sort(),
    );
    for (const key of ["pericia", "recurso", "audiencia"] as const) {
      expect([...columns(key)]).toEqual([SUBFLOW_BOARD_COLUMNS[key]]);
    }
  });

  it("END da raiz: closeReason padronizado e SET_PROCESS_STATUS conforme a regra aprovada", () => {
    const ends = graphs.trabalhista.nodes.filter(
      (node): node is Extract<WorkflowNode, { type: "END" }> =>
        node.type === "END",
    );
    expect(ends.map((end) => end.closeReason).sort()).toEqual(
      [...ROOT_CLOSE_REASONS].sort(),
    );
    for (const end of ends) {
      const status =
        PROCESS_STATUS_ON_CLOSE[
          end.closeReason as keyof typeof PROCESS_STATUS_ON_CLOSE
        ];
      expect(end.onEnter ?? [], end.key).toEqual(
        status
          ? [{ kind: "SET_PROCESS_STATUS", key: "status-processo", status }]
          : [],
      );
    }
  });

  it("toda TASK/DECISION declara capability + assigneeRole, sem ids de pessoa", () => {
    for (const graph of Object.values(graphs)) {
      for (const node of graph.nodes) {
        if (node.type !== "TASK" && node.type !== "DECISION") continue;
        expect(Object.keys(node.metadata ?? {}).sort(), node.key).toEqual([
          "assigneeRole",
          "capability",
        ]);
      }
    }
  });

  it("documentos iniciais e contratação: checklist nunca bloqueia (required=false)", () => {
    for (const key of ["DOCUMENTOS_INICIAIS", "CONTRATACAO"]) {
      const node = nodeOf("trabalhista", key) as Extract<
        WorkflowNode,
        { type: "TASK" }
      >;
      expect(node.task.checklist!.length).toBeGreaterThan(0);
      expect(
        node.task.checklist!.every((item) => item.required === false),
      ).toBe(true);
    }
  });

  it("tipos vêm dos catálogos de produto (listas abertas; OUTRO/OUTRA sempre presente)", () => {
    const optionKeys = (key: keyof typeof graphs, node: string) =>
      (
        nodeOf(key, node) as Extract<WorkflowNode, { type: "DECISION" }>
      ).options.map((o) => o.key);
    expect(optionKeys("recurso", "DEFINIR_TIPO")).toEqual([...RECURSO_TIPOS]);
    expect(RECURSO_TIPOS).toContain("OUTRO");
    expect(optionKeys("pericia", "DEFINIR_TIPO")).toEqual([...PERICIA_TIPOS]);
    expect(PERICIA_TIPOS).toContain("OUTRA");
    // Resultado da audiência = closeReason do END = outcome recebido na raiz.
    expect(optionKeys("audiencia", "RESULTADO_AUDIENCIA")).toEqual([
      ...AUDIENCIA_RESULTADOS,
    ]);
  });
});

describe("bundle-validator — mutações detectadas", () => {
  it("remover pericia do bundle ⇒ referência de subfluxo quebrada", () => {
    const bundle = structuredClone(TRABALHISTA_BUNDLE) as WorkflowBundle;
    bundle.definitions = bundle.definitions.filter((d) => d.key !== "pericia");
    const issues = validateTrabalhistaBundle(bundle);
    expect(issues.length).toBeGreaterThan(0);
    expect(
      issues.every(
        (i) =>
          i.code === "SUBFLOW_REF_MISSING" && i.definitionKey === "trabalhista",
      ),
    ).toBe(true);
  });

  it("capability fora do catálogo, papel inválido e id de pessoa na metadata", () => {
    expect(
      codes(
        mutate("trabalhista", (g) => {
          g.nodes[1].metadata = {
            capability: "APROVAR_TUDO",
            assigneeRole: "TITULAR",
          };
          g.nodes[2].metadata = {
            capability: "TASK_EXECUTE",
            assigneeRole: "ESTAGIARIO",
          };
          g.nodes[3].metadata = {
            capability: "TASK_EXECUTE",
            assigneeRole: "EXECUTOR",
            userId: 7,
          };
          delete g.nodes[4].metadata;
        }),
      ).sort(),
    ).toEqual(
      [
        "MISSING_RESPONSIBILITY",
        "UNKNOWN_ASSIGNEE_ROLE",
        "UNKNOWN_CAPABILITY",
        "UNKNOWN_METADATA_FIELD",
      ].sort(),
    );
  });

  it("evento fora do catálogo, evento de triagem aplicado e DomainEvent desconhecido", () => {
    expect(
      codes(
        mutate("pericia", (g) => {
          const wait = g.nodes.find((n) => n.key === "AGUARDAR_LAUDO")!;
          wait.transitions = [
            {
              on: "JUDICIAL_EVENT",
              event: "LAUDO_INEXISTENTE",
              to: "ANALISAR_LAUDO",
            },
            { on: "JUDICIAL_EVENT", event: "INTIMACAO", to: "ANALISAR_LAUDO" },
            {
              on: "DOMAIN_EVENT",
              event: "PERICIA_SUMIU",
              to: "ANALISAR_LAUDO",
            },
          ];
        }),
      ).sort(),
    ).toEqual(
      [
        "TRIAGE_EVENT_APPLIED",
        "UNKNOWN_DOMAIN_EVENT",
        "UNKNOWN_JUDICIAL_EVENT",
      ].sort(),
    );
  });

  it("versão diferente e key duplicada no mesmo bundle", () => {
    const bundle = structuredClone(TRABALHISTA_BUNDLE) as WorkflowBundle;
    bundle.definitions = [
      ...bundle.definitions.map((d) =>
        d.key === "recurso" ? { ...d, version: 2 } : d,
      ),
      bundle.definitions[1],
    ];
    expect(codes(bundle)).toEqual(
      expect.arrayContaining(["VERSION_MISMATCH", "DUPLICATE_KEY"]),
    );
  });

  it("outcome de SUBFLOW_ENDED que nenhum END do filho produz e subflowKey nunca disparado", () => {
    expect(
      codes(
        mutate("trabalhista", (g) => {
          const pericia = g.globalTransitions.find(
            (t) => t.key === "PERICIA_POR_AUDIENCIA",
          )!;
          pericia.outcome = "PERICIAA";
          const instrucao = g.globalTransitions.find(
            (t) => t.key === "INSTRUCAO_ENCERRADA",
          )!;
          instrucao.subflowKey = "OITIVA";
        }),
      ).sort(),
    ).toEqual(["UNKNOWN_SUBFLOW_KEY", "UNKNOWN_SUBFLOW_OUTCOME"]);
  });

  it("definition que ninguém dispara é órfã; definition inválida é reportada", () => {
    const bundle = structuredClone(TRABALHISTA_BUNDLE) as WorkflowBundle;
    const orphan = {
      ...structuredClone(bundle.definitions[1]),
      key: "pericia-avulsa",
    };
    const broken = {
      ...structuredClone(bundle.definitions[1]),
      key: "quebrada",
      definition: { initialNode: "NAO_EXISTE", nodes: [] },
    };
    bundle.definitions = [...bundle.definitions, orphan, broken];
    const issues = validateTrabalhistaBundle(bundle);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ORPHAN_DEFINITION",
          definitionKey: "pericia-avulsa",
        }),
        expect.objectContaining({
          code: "DEFINITION_INVALID",
          definitionKey: "quebrada",
        }),
      ]),
    );
  });
});
