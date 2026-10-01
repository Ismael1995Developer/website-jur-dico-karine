import { describe, expect, it } from "vitest";
import type { WorkflowCondition } from "../definition/types";
import {
  evaluateCondition,
  isFactRef,
  resolveFact,
  resolveValue,
  type FactScope,
} from "./conditions";

const scope: FactScope = {
  context: {
    pericia: { tipo: "MEDICA", laudoEntregue: false, observacao: null },
    partes: [{ nome: "A" }, { nome: "B" }],
    valor: 1000,
  },
  signal: {
    type: "JUDICIAL_EVENT",
    eventType: "SENTENCA",
    payload: { resultado: "PROCEDENTE" },
  },
  node: { key: "AGUARDAR", type: "WAIT", visit: 2 },
};

const check = (condition: WorkflowCondition) =>
  evaluateCondition(condition, scope);

describe("conditions — DSL declarativa", () => {
  it("N. equals (estrito, sem coerção)", () => {
    expect(check({ fact: "pericia.tipo", equals: "MEDICA" })).toBe(true);
    expect(check({ fact: "pericia.tipo", equals: "CONTABIL" })).toBe(false);
    expect(check({ fact: "valor", equals: 1000 })).toBe(true);
    expect(check({ fact: "valor", equals: "1000" })).toBe(false);
    expect(check({ fact: "pericia.laudoEntregue", equals: false })).toBe(true);
  });

  it("O. in", () => {
    expect(
      check({ fact: "pericia.tipo", in: ["MEDICA", "INSALUBRIDADE"] }),
    ).toBe(true);
    expect(check({ fact: "pericia.tipo", in: ["CONTABIL"] })).toBe(false);
    expect(check({ fact: "nao.existe", in: ["X"] })).toBe(false);
  });

  it("P. exists: presente e não nulo", () => {
    expect(check({ fact: "pericia.tipo", exists: true })).toBe(true);
    expect(check({ fact: "pericia.laudoEntregue", exists: true })).toBe(true);
    expect(check({ fact: "pericia.observacao", exists: true })).toBe(false);
    expect(check({ fact: "nao.existe", exists: false })).toBe(true);
  });

  it("Q. all / any / not", () => {
    const medica = { fact: "pericia.tipo", equals: "MEDICA" } as const;
    const contabil = { fact: "pericia.tipo", equals: "CONTABIL" } as const;
    expect(check({ all: [medica, { fact: "valor", exists: true }] })).toBe(
      true,
    );
    expect(check({ all: [medica, contabil] })).toBe(false);
    expect(check({ any: [contabil, medica] })).toBe(true);
    expect(check({ any: [contabil] })).toBe(false);
    expect(check({ not: contabil })).toBe(true);
    expect(check({ not: { any: [contabil, medica] } })).toBe(false);
  });

  it("caminho inexistente nunca lança: equals/in → false, exists:false → true", () => {
    expect(() => check({ fact: "a.b.c.d", equals: 1 })).not.toThrow();
    expect(check({ fact: "valor.dentro.de.numero", equals: 1 })).toBe(false);
    expect(check({ fact: "a.b", equals: null })).toBe(false);
  });

  it("raízes $signal e $node; índice de array", () => {
    expect(
      check({ fact: "$signal.payload.resultado", equals: "PROCEDENTE" }),
    ).toBe(true);
    expect(check({ fact: "$signal.eventType", equals: "SENTENCA" })).toBe(true);
    expect(check({ fact: "$node.visit", equals: 2 })).toBe(true);
    expect(check({ fact: "partes.1.nome", equals: "B" })).toBe(true);
    expect(check({ fact: "partes.9.nome", exists: false })).toBe(true);
  });

  it("nunca navega no protótipo (defesa extra além do schema)", () => {
    expect(resolveFact("__proto__", scope)).toBeUndefined();
    expect(resolveFact("pericia.constructor", scope)).toBeUndefined();
    expect(resolveFact("pericia.toString", scope)).toBeUndefined();
  });

  it("resolveValue: literal, $fact e fato ausente (null); sempre uma cópia", () => {
    expect(resolveValue("literal", scope)).toBe("literal");
    expect(resolveValue({ $fact: "pericia.tipo" }, scope)).toBe("MEDICA");
    expect(resolveValue({ $fact: "nao.existe" }, scope)).toBeNull();
    const copy = resolveValue({ $fact: "pericia" }, scope);
    expect(copy).toEqual(scope.context.pericia);
    expect(copy).not.toBe(scope.context.pericia);
    expect(isFactRef({ $fact: "x" })).toBe(true);
    expect(isFactRef({ $fact: "x", outro: 1 })).toBe(false);
  });
});
