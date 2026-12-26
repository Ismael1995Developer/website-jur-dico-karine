import { describe, expect, it } from "vitest";
import { calcularAnosDeAtuacao } from "./ExperienceCalculator";

describe("calcularAnosDeAtuacao", () => {
  it("conta anos completos a partir da data local", () => {
    expect(calcularAnosDeAtuacao("2022-01-01", new Date(2026, 11, 26))).toBe(4);
    expect(calcularAnosDeAtuacao("2021-09-01", new Date(2026, 7, 31))).toBe(4);
    expect(calcularAnosDeAtuacao("2021-09-01", new Date(2026, 8, 1))).toBe(5);
  });

  it("nunca devolve negativo nem quebra com data inválida", () => {
    expect(calcularAnosDeAtuacao("2030-01-01", new Date(2026, 0, 1))).toBe(0);
    expect(calcularAnosDeAtuacao("", new Date(2026, 0, 1))).toBe(0);
  });
});
