import { describe, expect, it } from "vitest";
import { computeFieldChanges } from "./diff";

const labels = { email: "E-mail", monthlyIncome: "Renda mensal", name: "Nome" };

describe("computeFieldChanges", () => {
  it("ignora chaves ausentes (undefined) — não é considerado mudança", () => {
    const changes = computeFieldChanges(
      { email: "a@a.com" },
      { email: undefined },
      labels,
    );
    expect(changes).toEqual([]);
  });

  it("null vira uma mudança para limpar (quando o valor atual não é nulo)", () => {
    const changes = computeFieldChanges(
      { email: "a@a.com" },
      { email: null },
      labels,
    );
    expect(changes).toEqual([
      { field: "email", label: "E-mail", before: "a@a.com", after: null },
    ]);
  });

  it("null quando já é nulo não é uma mudança (idempotente)", () => {
    const changes = computeFieldChanges(
      { email: null },
      { email: null },
      labels,
    );
    expect(changes).toEqual([]);
  });

  it("detecta um valor novo real", () => {
    const changes = computeFieldChanges(
      { name: "Maria" },
      { name: "Maria Silva" },
      labels,
    );
    expect(changes).toEqual([
      { field: "name", label: "Nome", before: "Maria", after: "Maria Silva" },
    ]);
  });

  it("mesmo valor não é uma mudança", () => {
    const changes = computeFieldChanges(
      { name: "Maria" },
      { name: "Maria" },
      labels,
    );
    expect(changes).toEqual([]);
  });

  it("tolera diferença de meio-centavo em valores monetários (arredondamento)", () => {
    const changes = computeFieldChanges(
      { monthlyIncome: 1500.001 },
      { monthlyIncome: 1500.002 },
      labels,
    );
    expect(changes).toEqual([]);
  });

  it("usa a chave crua como rótulo quando não há label mapeado", () => {
    const changes = computeFieldChanges({ foo: "a" }, { foo: "b" }, labels);
    expect(changes).toEqual([
      { field: "foo", label: "foo", before: "a", after: "b" },
    ]);
  });
});
