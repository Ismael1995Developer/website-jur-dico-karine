import { describe, expect, it } from "vitest";
import type { JsonObject } from "../definition/types";
import type { FactScope } from "./conditions";
import { applyContextPatch } from "./context";
import { WorkflowDefinitionError } from "./errors";

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

function scopeWith(context: JsonObject): FactScope {
  return {
    context,
    signal: { type: "DOMAIN_EVENT", payload: { data: "2026-10-01" } },
    node: null,
  };
}

describe("applyContextPatch — imutável", () => {
  it("SET cria o caminho; UNSET remove; o contexto de entrada não muda", () => {
    const input = deepFreeze({ a: { b: 1 }, manter: "sim" }) as JsonObject;
    const { context, applied } = applyContextPatch(
      input,
      [
        { op: "SET", path: "pericia.tipo", value: "MEDICA" },
        { op: "SET", path: "a.c", value: [1, 2] },
        { op: "UNSET", path: "a.b" },
      ],
      scopeWith(input),
    );
    expect(context).toEqual({
      a: { c: [1, 2] },
      manter: "sim",
      pericia: { tipo: "MEDICA" },
    });
    expect(input).toEqual({ a: { b: 1 }, manter: "sim" });
    expect(context).not.toBe(input);
    expect(applied).toHaveLength(3);
  });

  it("SET com $fact resolve contra o escopo; fato ausente vira null", () => {
    const input = { origem: { valor: 10 } } as JsonObject;
    const { context, applied } = applyContextPatch(
      input,
      [
        { op: "SET", path: "copia", value: { $fact: "origem" } },
        { op: "SET", path: "data", value: { $fact: "$signal.payload.data" } },
        { op: "SET", path: "ausente", value: { $fact: "nao.tem" } },
      ],
      scopeWith(input),
    );
    expect(context).toMatchObject({
      copia: { valor: 10 },
      data: "2026-10-01",
      ausente: null,
    });
    // Cópia, não referência para o contexto de entrada.
    expect(context.copia).not.toBe(input.origem);
    expect(applied[1]).toEqual({
      op: "SET",
      path: "data",
      value: "2026-10-01",
    });
  });

  it("UNSET de caminho inexistente é no-op", () => {
    const input = { a: 1 } as JsonObject;
    expect(
      applyContextPatch(
        input,
        [{ op: "UNSET", path: "x.y.z" }],
        scopeWith(input),
      ).context,
    ).toEqual({ a: 1 });
  });

  it("SET atravessando valor que não é objeto: erro previsível (não sobrescreve em silêncio)", () => {
    const input = { a: "texto" } as JsonObject;
    expect(() =>
      applyContextPatch(
        input,
        [{ op: "SET", path: "a.b", value: 1 }],
        scopeWith(input),
      ),
    ).toThrow(WorkflowDefinitionError);
    expect(() =>
      applyContextPatch(
        input,
        [{ op: "SET", path: "a.b", value: 1 }],
        scopeWith(input),
      ),
    ).toThrow(expect.objectContaining({ code: "CONTEXT_PATH_CONFLICT" }));
  });
});
