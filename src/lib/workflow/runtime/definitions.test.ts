import { describe, expect, it } from "vitest";
import {
  assertCanDrive,
  assertCanStartRoot,
  assertSubflowDefinition,
} from "./definitions";

const def = (status: string, version = 1) => ({
  id: 5,
  key: "pericia",
  version,
  status,
});

describe("regras de uso de WorkflowDefinition", () => {
  it("caso raiz NOVO só nasce de PUBLISHED", () => {
    expect(() => assertCanStartRoot(def("PUBLISHED"))).not.toThrow();
    for (const status of ["DRAFT", "RETIRED"]) {
      expect(() => assertCanStartRoot(def(status))).toThrowError(
        expect.objectContaining({
          code: "DEFINITION_NOT_STARTABLE",
          status: 409,
        }),
      );
    }
  });

  it("instância existente/subfluxo: PUBLISHED e RETIRED dirigem; DRAFT nunca", () => {
    expect(() => assertCanDrive(def("PUBLISHED"))).not.toThrow();
    expect(() => assertCanDrive(def("RETIRED"))).not.toThrow();
    expect(() => assertCanDrive(def("DRAFT"))).toThrowError(
      expect.objectContaining({ code: "DEFINITION_NOT_EXECUTABLE" }),
    );
  });

  it("subfluxo: key + MESMA versão do pai; ausente = erro de configuração; DRAFT recusado", () => {
    expect(() => assertSubflowDefinition(null, "pericia", 2)).toThrowError(
      expect.objectContaining({
        code: "SUBFLOW_DEFINITION_NOT_FOUND",
        status: 422,
        details: { key: "pericia", version: 2 },
      }),
    );
    expect(() =>
      assertSubflowDefinition(def("DRAFT", 2), "pericia", 2),
    ).toThrowError(
      expect.objectContaining({ code: "DEFINITION_NOT_EXECUTABLE" }),
    );
    const retired = def("RETIRED", 2);
    expect(assertSubflowDefinition(retired, "pericia", 2)).toBe(retired);
  });
});
