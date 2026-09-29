import { describe, expect, it } from "vitest";
import { createLegalActionSchema, updateLegalActionSchema } from "./validation";

describe("updateLegalActionSchema — PATCH parcial (Workflow Rodada 1)", () => {
  it("campos omitidos continuam omitidos: sem priority/documentIds/checklist injetados por default", () => {
    const result = updateLegalActionSchema.parse({ title: "Novo título" });
    expect(result).toEqual({ title: "Novo título" });
  });

  it("aceita id nos itens do checklist e remoção explícita", () => {
    const result = updateLegalActionSchema.parse({
      checklist: [
        { id: 3, title: "RG", completed: true, required: false },
        { title: "Item novo" },
      ],
      checklistRemovedIds: [4],
    });
    expect(result.checklist).toEqual([
      { id: 3, title: "RG", completed: true, required: false },
      { title: "Item novo", completed: false },
    ]);
    expect(result.checklistRemovedIds).toEqual([4]);
  });

  it("payload antigo (itens sem id, sem required) continua válido", () => {
    expect(
      updateLegalActionSchema.safeParse({
        checklist: [{ title: "RG", completed: false }],
      }).success,
    ).toBe(true);
  });
});

describe("createLegalActionSchema", () => {
  it("aceita ação vinculada a cliente com checklist", () => {
    const result = createLegalActionSchema.safeParse({
      title: "Reclamatória de horas extras",
      actionType: "Reclamatória trabalhista",
      clientId: "12",
      priority: "alta",
      dueDate: "2026-08-20",
      checklist: [{ title: "Separar contracheques", completed: false }],
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.clientId).toBe(12);
  });

  it("rejeita ação sem cliente", () => {
    expect(
      createLegalActionSchema.safeParse({
        title: "Preparar defesa",
        actionType: "Contestação",
      }).success,
    ).toBe(false);
  });
});
