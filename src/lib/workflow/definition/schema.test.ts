import { describe, expect, it } from "vitest";
import { TEST_FIXTURE_DEFINITION_JSON } from "../templates/test-fixture";
import { parseWorkflowGraph } from "./schema";

function minimal(overrides: Record<string, unknown> = {}) {
  return {
    initialNode: "A",
    nodes: [
      {
        key: "A",
        type: "TASK",
        label: "A",
        boardColumn: "COL",
        task: { title: "Tarefa" },
        transitions: [{ on: "TASK_COMPLETED", to: "FIM" }],
        ...overrides,
      },
      { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
    ],
  };
}

function schemaErrors(json: unknown): string[] {
  const parsed = parseWorkflowGraph(json);
  return parsed.success
    ? []
    : parsed.issues.map((i) => `${i.path}: ${i.message}`);
}

describe("schema da WorkflowDefinition", () => {
  it("aceita o fixture de teste (JSON puro, serializável)", () => {
    expect(parseWorkflowGraph(TEST_FIXTURE_DEFINITION_JSON).success).toBe(true);
    expect(
      parseWorkflowGraph(
        JSON.parse(JSON.stringify(TEST_FIXTURE_DEFINITION_JSON)),
      ).success,
    ).toBe(true);
  });

  it("objetos são estritos: chave desconhecida (erro de digitação) é rejeitada", () => {
    expect(schemaErrors(minimal({ trasitions: [] }))).not.toEqual([]);
  });

  it("chave de nó fora do padrão MAIÚSCULAS_E_UNDERSCORE é rejeitada", () => {
    const graph = minimal();
    graph.nodes[0].key = "elaborar-inicial";
    expect(schemaErrors(graph).join()).toMatch(/Chave de nó/);
  });

  it("boardColumn é obrigatório", () => {
    const graph = minimal();
    delete (graph.nodes[0] as Record<string, unknown>).boardColumn;
    expect(schemaErrors(graph).join()).toMatch(/boardColumn/);
  });

  it("condição: não mistura operadores e não navega no protótipo", () => {
    expect(
      schemaErrors(
        minimal({
          transitions: [
            {
              on: "TASK_COMPLETED",
              to: "FIM",
              when: { fact: "x", equals: 1, in: [1] },
            },
          ],
        }),
      ),
    ).not.toEqual([]);
    expect(
      schemaErrors(
        minimal({
          transitions: [
            {
              on: "TASK_COMPLETED",
              to: "FIM",
              when: { fact: "__proto__.polluted", exists: true },
            },
          ],
        }),
      ).join(),
    ).toMatch(/segmento proibido/);
  });

  it("condição não aceita código: operador desconhecido é rejeitado", () => {
    expect(
      schemaErrors(
        minimal({
          transitions: [
            { on: "TASK_COMPLETED", to: "FIM", when: { eval: "1 === 1" } },
          ],
        }),
      ),
    ).not.toEqual([]);
  });

  it("$fact mal formado nunca vira literal por acidente", () => {
    expect(
      schemaErrors(
        minimal({
          onEnter: [
            {
              kind: "CREATE_REMINDER",
              key: "r",
              title: "Lembrete",
              params: { quando: { $fact: "caminho inválido!" } },
            },
          ],
        }),
      ),
    ).not.toEqual([]);
  });

  it("V1: efeito CREATE_DEADLINE não pode criar prazo fatal (exige confirmação humana)", () => {
    expect(
      schemaErrors(
        minimal({
          onEnter: [
            {
              kind: "CREATE_DEADLINE",
              key: "prazo",
              title: "Réplica",
              params: { isFatal: true },
            },
          ],
        }),
      ).join(),
    ).toMatch(/confirmação humana/);
  });

  it("efeito declarável não inclui CREATE_TASK (gerado pelo próprio nó TASK)", () => {
    expect(
      schemaErrors(
        minimal({ onEnter: [{ kind: "CREATE_TASK", key: "t", title: "X" }] }),
      ),
    ).not.toEqual([]);
  });

  it("patch de contexto não escreve em segmento proibido", () => {
    expect(
      schemaErrors(
        minimal({
          transitions: [
            {
              on: "TASK_COMPLETED",
              to: "FIM",
              context: [{ op: "SET", path: "a.__proto__.b", value: 1 }],
            },
          ],
        }),
      ).join(),
    ).toMatch(/segmento proibido/);
  });
});
