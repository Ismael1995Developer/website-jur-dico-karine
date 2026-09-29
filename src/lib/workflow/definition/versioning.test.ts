import { describe, expect, it } from "vitest";
import { WorkflowDefinitionError } from "../engine/errors";
import {
  TEST_FIXTURE_DEFINITION,
  TEST_FIXTURE_DEFINITION_JSON,
} from "../templates/test-fixture";
import { compileWorkflowDefinition } from "./compile";
import {
  CURRENT_ENGINE_VERSION,
  assertSupportedEngineVersion,
  canonicalizeDefinition,
  computeDefinitionChecksum,
  isSupportedEngineVersion,
  verifyDefinitionChecksum,
} from "./versioning";

describe("checksum/canonicalização", () => {
  it("AC. checksum é estável para a mesma definition (sha256 da forma canônica)", () => {
    const first = computeDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON);
    const second = computeDefinitionChecksum(
      structuredClone(TEST_FIXTURE_DEFINITION_JSON),
    );
    expect(first).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(second).toBe(first);
  });

  it("AD. reordenar chaves de objeto NÃO muda o checksum", () => {
    const a = {
      initialNode: "A",
      nodes: [{ key: "A", type: "END", label: "x" }],
    };
    const b = {
      nodes: [{ label: "x", type: "END", key: "A" }],
      initialNode: "A",
    };
    expect(canonicalizeDefinition(a)).toBe(canonicalizeDefinition(b));
    expect(computeDefinitionChecksum(a)).toBe(computeDefinitionChecksum(b));
  });

  it("reordenar ARRAY muda o checksum (ordem de transições importa)", () => {
    const a = { list: [1, 2] };
    const b = { list: [2, 1] };
    expect(computeDefinitionChecksum(a)).not.toBe(computeDefinitionChecksum(b));
  });

  it("qualquer mudança de conteúdo muda o checksum", () => {
    const changed = structuredClone(TEST_FIXTURE_DEFINITION_JSON);
    changed.nodes[0].label = "Coletar dados";
    expect(computeDefinitionChecksum(changed)).not.toBe(
      computeDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON),
    );
  });

  it("forma canônica: chaves ordenadas, sem espaços, undefined some (como em JSON)", () => {
    expect(
      canonicalizeDefinition({ b: 1, a: [true, null, "x"], c: undefined }),
    ).toBe('{"a":[true,null,"x"],"b":1}');
  });

  it("valor não-JSON é recusado (função, NaN, Date)", () => {
    expect(() => canonicalizeDefinition({ f: () => 1 })).toThrow(
      WorkflowDefinitionError,
    );
    expect(() => canonicalizeDefinition({ n: Number.NaN })).toThrow(
      /não finito/,
    );
    expect(() => canonicalizeDefinition({ d: new Date(0) })).toThrow(
      /não literal/,
    );
  });

  it("verifyDefinitionChecksum confere e rejeita", () => {
    const checksum = computeDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON);
    expect(
      verifyDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON, checksum),
    ).toBe(true);
    expect(
      verifyDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON, "sha256:00"),
    ).toBe(false);
  });
});

describe("engineVersion", () => {
  it("versão atual é suportada; outras não", () => {
    expect(isSupportedEngineVersion(CURRENT_ENGINE_VERSION)).toBe(true);
    expect(isSupportedEngineVersion(2)).toBe(false);
    expect(() => assertSupportedEngineVersion(0)).toThrow(
      expect.objectContaining({ code: "UNSUPPORTED_ENGINE_VERSION" }),
    );
  });

  it("AE. compile recusa engineVersion não suportada antes de olhar o conteúdo", () => {
    expect(() =>
      compileWorkflowDefinition({
        ...TEST_FIXTURE_DEFINITION,
        engineVersion: 2,
      }),
    ).toThrow(expect.objectContaining({ code: "UNSUPPORTED_ENGINE_VERSION" }));
  });
});

describe("compileWorkflowDefinition", () => {
  it("compila o fixture: índice de nós + grafo congelado (decide não consegue alterá-lo)", () => {
    const compiled = compileWorkflowDefinition(TEST_FIXTURE_DEFINITION);
    expect(compiled.nodes.get("AVALIAR")?.type).toBe("DECISION");
    expect(Object.isFrozen(compiled.graph)).toBe(true);
    expect(Object.isFrozen(compiled.graph.nodes[0])).toBe(true);
  });

  it("formato inválido → INVALID_SCHEMA com issues", () => {
    let error: unknown;
    try {
      compileWorkflowDefinition({
        ...TEST_FIXTURE_DEFINITION,
        definition: { initialNode: "A", nodes: [] },
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(WorkflowDefinitionError);
    expect(error).toMatchObject({ code: "INVALID_SCHEMA", status: 422 });
    expect((error as WorkflowDefinitionError).issues.length).toBeGreaterThan(0);
  });

  it("grafo inválido → INVALID_GRAPH com as issues do validator", () => {
    const broken = structuredClone(TEST_FIXTURE_DEFINITION_JSON);
    broken.initialNode = "NAO_EXISTE";
    expect(() =>
      compileWorkflowDefinition({
        ...TEST_FIXTURE_DEFINITION,
        definition: broken,
      }),
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_GRAPH",
        issues: expect.arrayContaining([
          expect.objectContaining({ code: "INITIAL_NODE_MISSING" }),
        ]),
      }),
    );
  });

  it("checksum informado precisa bater (conteúdo alterado após publicar)", () => {
    const checksum = computeDefinitionChecksum(TEST_FIXTURE_DEFINITION_JSON);
    expect(() =>
      compileWorkflowDefinition({ ...TEST_FIXTURE_DEFINITION, checksum }),
    ).not.toThrow();
    expect(() =>
      compileWorkflowDefinition({
        ...TEST_FIXTURE_DEFINITION,
        checksum: "sha256:adulterado",
      }),
    ).toThrow(expect.objectContaining({ code: "CHECKSUM_MISMATCH" }));
  });
});
