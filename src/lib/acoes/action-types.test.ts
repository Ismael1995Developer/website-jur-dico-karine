import { describe, expect, it } from "vitest";
import { ACTION_TYPES, isListedActionType } from "./action-types";
import { createLegalActionSchema } from "./validation";

describe("ACTION_TYPES", () => {
  it("não tem modalidades repetidas", () => {
    expect(new Set(ACTION_TYPES).size).toBe(ACTION_TYPES.length);
  });

  it("toda modalidade passa na validação do campo (2–80 caracteres)", () => {
    const field = createLegalActionSchema.shape.actionType;
    for (const type of ACTION_TYPES) {
      expect(field.safeParse(type).success).toBe(true);
    }
  });

  it("isListedActionType reconhece só tipos da lista", () => {
    expect(isListedActionType("Reclamatória trabalhista")).toBe(true);
    expect(isListedActionType("  Reclamatória trabalhista ")).toBe(true);
    expect(isListedActionType("Tipo antigo qualquer")).toBe(false);
    expect(isListedActionType("")).toBe(false);
  });
});
