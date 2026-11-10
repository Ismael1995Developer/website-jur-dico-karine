import { describe, expect, it } from "vitest";
import {
  dueStatus,
  moveItem,
  parseDragId,
  stageNameTaken,
} from "./kanban-utils";
import type { LegalActionStageDTO } from "@/lib/acoes/types";

const today = "2026-11-09";

describe("dueStatus", () => {
  it("sem prazo é neutro", () => {
    expect(dueStatus(null, false, { today })).toBe("none");
  });

  it("isLate do servidor manda (vermelho)", () => {
    expect(dueStatus("2026-11-01T15:00:00.000Z", true, { today })).toBe("late");
  });

  it("vence hoje ou em até 3 dias = próximo", () => {
    expect(dueStatus("2026-11-09T15:00:00.000Z", false, { today })).toBe(
      "soon",
    );
    expect(dueStatus("2026-11-12T15:00:00.000Z", false, { today })).toBe(
      "soon",
    );
    expect(dueStatus("2026-11-13T15:00:00.000Z", false, { today })).toBe("ok");
  });

  it("etapa terminal nunca fica amarela", () => {
    expect(
      dueStatus("2026-11-10T15:00:00.000Z", false, { today, terminal: true }),
    ).toBe("ok");
  });

  it("data passada sem isLate (ação concluída) não vira próximo", () => {
    expect(dueStatus("2026-11-01T15:00:00.000Z", false, { today })).toBe("ok");
  });
});

describe("moveItem", () => {
  it("reordena sem mutar o original", () => {
    const original = ["Entrada", "Análise", "Em andamento", "Concluído"];
    expect(moveItem(original, 2, 1)).toEqual([
      "Entrada",
      "Em andamento",
      "Análise",
      "Concluído",
    ]);
    expect(original[1]).toBe("Análise");
  });

  it("limita o destino às bordas", () => {
    expect(moveItem([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, -5)).toEqual([3, 1, 2]);
  });
});

describe("stageNameTaken", () => {
  const stage = (id: number, name: string, active = true) =>
    ({
      id,
      name,
      active,
      key: "X",
      color: "gray",
      sortOrder: 0,
    }) as LegalActionStageDTO;
  const stages = [stage(1, "Em Análise"), stage(2, "Arquivo", false)];

  it("ignora acento, caixa e espaços", () => {
    expect(stageNameTaken(stages, "  em   analise ")).toBe(true);
  });
  it("etapa inativa e a própria etapa não contam", () => {
    expect(stageNameTaken(stages, "Arquivo")).toBe(false);
    expect(stageNameTaken(stages, "Em análise", 1)).toBe(false);
  });
});

describe("parseDragId", () => {
  it("distingue coluna de card", () => {
    expect(parseDragId("stage-12")).toEqual({ type: "stage", id: 12 });
    expect(parseDragId("action-7")).toEqual({ type: "action", id: 7 });
    expect(parseDragId("12")).toBeNull();
  });
});
