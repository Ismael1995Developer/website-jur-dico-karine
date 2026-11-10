import { describe, expect, it } from "vitest";
import { buildProcessPrefill } from "./prefill";

describe("buildProcessPrefill", () => {
  it("TRT4 → trabalhista/RS, CNJ mascarado", () => {
    expect(
      buildProcessPrefill({
        processNumber: "00012345620265040401",
        orgao: "1ª Vara do Trabalho",
        classe: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
      }),
    ).toEqual({
      processNumber: "0001234-56.2026.5.04.0401",
      area: "trabalhista",
      state: "RS",
      court: "1ª Vara do Trabalho",
      description: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
    });
  });

  it("TJRS (8.21) → UF RS, área fica para a pessoa escolher", () => {
    const prefill = buildProcessPrefill({
      processNumber: "50000011220268210001",
      orgao: null,
      classe: null,
    });
    expect(prefill).toMatchObject({ state: "RS", area: null });
  });

  it("TRT12 → SC; CNJ incompleto → null", () => {
    expect(
      buildProcessPrefill({
        processNumber: "00000001120265120001",
        orgao: null,
        classe: null,
      })?.state,
    ).toBe("SC");
    expect(
      buildProcessPrefill({ processNumber: null, orgao: null, classe: null }),
    ).toBeNull();
  });
});
