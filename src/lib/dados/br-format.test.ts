import { describe, expect, it } from "vitest";
import {
  formatBrDate,
  parseBooleanCell,
  parseBrDateCell,
  parseBrDateToDateKey,
  parseDigitsCell,
  parseIntCell,
  parseMoneyCell,
  parseTextCell,
  resolveLabeledCell,
} from "./br-format";

describe("parseBrDateCell", () => {
  it("aceita dd/mm/aaaa, nunca confunde dia com mês", () => {
    // 01/02/2026 é 1º de fevereiro — nunca 2 de janeiro (armadilha mm/dd).
    const date = parseBrDateCell("01/02/2026");
    expect(date?.getUTCMonth()).toBe(1); // fevereiro (0-indexado)
    expect(date?.getUTCDate()).toBe(1);
  });

  it("aceita um objeto Date diretamente (célula formatada como data no Excel)", () => {
    const date = parseBrDateCell(new Date(Date.UTC(2026, 7, 5)));
    expect(date?.getUTCFullYear()).toBe(2026);
    expect(date?.getUTCMonth()).toBe(7);
    expect(date?.getUTCDate()).toBe(5);
  });

  it("rejeita datas inválidas (32/01, 31/02) sem rolar para o mês seguinte", () => {
    expect(parseBrDateCell("32/01/2026")).toBeNull();
    expect(parseBrDateCell("31/02/2026")).toBeNull();
  });

  it("retorna null para vazio", () => {
    expect(parseBrDateCell("")).toBeNull();
    expect(parseBrDateCell(null)).toBeNull();
    expect(parseBrDateCell(undefined)).toBeNull();
  });
});

describe("parseBrDateToDateKey", () => {
  it("converte para YYYY-MM-DD", () => {
    expect(parseBrDateToDateKey("05/08/2026")).toBe("2026-08-05");
  });
});

describe("formatBrDate", () => {
  it("formata para dd/mm/aaaa", () => {
    expect(formatBrDate("2026-08-05")).toBe("05/08/2026");
  });
  it("retorna string vazia para valor vazio", () => {
    expect(formatBrDate(null)).toBe("");
    expect(formatBrDate(undefined)).toBe("");
  });
});

describe("parseMoneyCell", () => {
  it("aceita número cru vindo do Excel", () => {
    expect(parseMoneyCell(1500.5)).toBe(1500.5);
  });
  it("aceita formato BR (ponto de milhar, vírgula decimal)", () => {
    expect(parseMoneyCell("1.500,00")).toBe(1500);
  });
  it("aceita prefixo R$", () => {
    expect(parseMoneyCell("R$ 1.500,00")).toBe(1500);
  });
  it("retorna null para vazio", () => {
    expect(parseMoneyCell("")).toBeNull();
    expect(parseMoneyCell(undefined)).toBeNull();
  });
});

describe("parseDigitsCell", () => {
  it("remove máscara de CPF/CNPJ", () => {
    expect(parseDigitsCell("123.456.789-00")).toBe("12345678900");
  });
  it("aceita número cru (telefone digitado sem máscara)", () => {
    expect(parseDigitsCell(11999990000)).toBe("11999990000");
  });
});

describe("parseTextCell / parseIntCell / parseBooleanCell", () => {
  it("trima texto e nunca devolve string vazia", () => {
    expect(parseTextCell("  Maria  ")).toBe("Maria");
    expect(parseTextCell("   ")).toBeUndefined();
  });
  it("parseia inteiro", () => {
    expect(parseIntCell("42")).toBe(42);
    expect(parseIntCell(3.9)).toBe(3);
  });
  it("aceita sim/não, verdadeiro/falso, 1/0", () => {
    expect(parseBooleanCell("Sim")).toBe(true);
    expect(parseBooleanCell("não")).toBe(false);
    expect(parseBooleanCell("1")).toBe(true);
    expect(parseBooleanCell("0")).toBe(false);
  });
});

describe("resolveLabeledCell", () => {
  const options = [
    { value: "em_andamento", label: "Em andamento" },
    { value: "arquivado", label: "Arquivado" },
  ];

  it("resolve pelo rótulo (dropdown) sem diferenciar acento/caixa", () => {
    expect(resolveLabeledCell("em andamento", options)).toBe("em_andamento");
    expect(resolveLabeledCell("EM ANDAMENTO", options)).toBe("em_andamento");
  });

  it("resolve pelo valor técnico direto", () => {
    expect(resolveLabeledCell("arquivado", options)).toBe("arquivado");
  });

  it("retorna undefined quando não bate com nada", () => {
    expect(resolveLabeledCell("outra coisa", options)).toBeUndefined();
  });
});
