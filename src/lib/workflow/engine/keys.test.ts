import { describe, expect, it } from "vitest";
import { workflowKeys } from "./keys";

describe("workflowKeys — chaves determinísticas", () => {
  it("mesmos dados geram sempre a mesma chave", () => {
    expect(workflowKeys.decision("REVISAR", 2)).toBe("decision:REVISAR:2");
    expect(workflowKeys.decision("REVISAR", 2)).toBe(
      workflowKeys.decision("REVISAR", 2),
    );
    expect(workflowKeys.taskCompleted(55)).toBe("task:55:done");
    expect(workflowKeys.judicialEvent(9)).toBe("event:9");
    expect(workflowKeys.domainEvent("CONTRACT_SIGNED", 12)).toBe(
      "domain:CONTRACT_SIGNED:12",
    );
    expect(workflowKeys.globalAction("CLOSE_CASE", "req-1")).toBe(
      "global:CLOSE_CASE:req-1",
    );
    expect(workflowKeys.manualOverride("req-2")).toBe("override:req-2");
    expect(workflowKeys.subflowEnded(33)).toBe("subflow-ended:33");
    expect(workflowKeys.start()).toBe("start");
  });

  it("chaves geradas pelo motor: tarefa/subfluxo por visita, passo AUTO e efeitos", () => {
    expect(workflowKeys.taskRef("ELABORAR", 1)).toBe("task:ELABORAR:1");
    expect(workflowKeys.completeTask("task:ELABORAR:1")).toBe(
      "task:ELABORAR:1:complete",
    );
    expect(workflowKeys.spawnRef("PERICIA", 3)).toBe("subflow:PERICIA:3");
    expect(workflowKeys.cancelSubflow("subflow:PERICIA:3")).toBe(
      "subflow:PERICIA:3:cancel",
    );
    expect(workflowKeys.autoStep("decision:X:1", 2)).toBe(
      "decision:X:1#auto:2",
    );
    expect(workflowKeys.enterEffect("A", 1, "lembrete")).toBe(
      "enter:A:1:lembrete",
    );
    expect(workflowKeys.transitionEffect("event:9", "prazo")).toBe(
      "on:event:9:prazo",
    );
  });

  it("visitas diferentes nunca colidem (laço revisão → elaboração)", () => {
    expect(workflowKeys.taskRef("ELABORAR", 1)).not.toBe(
      workflowKeys.taskRef("ELABORAR", 2),
    );
  });

  it("rejeita partes vazias e ids inválidos", () => {
    expect(() => workflowKeys.decision("", 1)).toThrow(TypeError);
    expect(() => workflowKeys.decision("X", 0)).toThrow(TypeError);
    expect(() => workflowKeys.judicialEvent(1.5)).toThrow(TypeError);
    expect(() => workflowKeys.manualOverride("")).toThrow(TypeError);
  });
});
