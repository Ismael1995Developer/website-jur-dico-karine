import { describe, expect, it } from "vitest";
import { digitosTelefone, formatarTelefone, telefoneValido } from "./telefone";

describe("formatarTelefone", () => {
  it("formata celular e fixo enquanto digita", () => {
    expect(formatarTelefone("5")).toBe("(5");
    expect(formatarTelefone("549")).toBe("(54) 9");
    expect(formatarTelefone("5499214")).toBe("(54) 9921-4");
    expect(formatarTelefone("5432221234")).toBe("(54) 3222-1234");
    expect(formatarTelefone("54992143922")).toBe("(54) 99214-3922");
  });

  it("descarta o DDI +55 colado e limita a 11 dígitos", () => {
    expect(formatarTelefone("+55 54 99214-3922")).toBe("(54) 99214-3922");
    expect(formatarTelefone("549921439229999")).toBe("(54) 99214-3922");
  });

  it("apagar tudo volta a vazio", () => {
    expect(formatarTelefone("")).toBe("");
    expect(formatarTelefone("(")).toBe("");
  });
});

describe("telefoneValido", () => {
  it("aceita 10 ou 11 dígitos", () => {
    expect(telefoneValido("(54) 3222-1234")).toBe(true);
    expect(telefoneValido("(54) 99214-3922")).toBe(true);
    expect(telefoneValido("(54) 9921")).toBe(false);
    expect(digitosTelefone("(54) 99214-3922")).toBe("54992143922");
  });
});
