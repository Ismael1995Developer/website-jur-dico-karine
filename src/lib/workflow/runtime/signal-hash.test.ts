import { describe, expect, it } from "vitest";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignalInput } from "../engine/signals";
import { computeSignalHash, normalizeSignal } from "./signal-hash";

const taskDone = (
  overrides: Partial<Record<string, unknown>> = {},
): WorkflowSignalInput =>
  ({
    type: "TASK_COMPLETED",
    signalKey: workflowKeys.taskCompleted(10),
    taskRef: "task:COLETAR:1",
    taskId: 10,
    source: "USER",
    actorId: 7,
    ...overrides,
  }) as WorkflowSignalInput;

const hashOf = (input: WorkflowSignalInput) =>
  computeSignalHash(normalizeSignal(input));

describe("signalHash — idempotência do sinal", () => {
  it("mesmo sinal ⇒ mesmo hash (sha256 da forma canônica)", () => {
    expect(hashOf(taskDone())).toBe(hashOf(taskDone()));
    expect(hashOf(taskDone())).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("ordem das chaves, espaços aparados e campo opcional ausente/undefined não mudam o hash", () => {
    const reordered = {
      actorId: 7,
      source: "USER",
      taskId: 10,
      taskRef: "task:COLETAR:1",
      signalKey: workflowKeys.taskCompleted(10),
      type: "TASK_COMPLETED",
    } as WorkflowSignalInput;
    expect(hashOf(reordered)).toBe(hashOf(taskDone()));
    expect(hashOf(taskDone({ taskRef: "  task:COLETAR:1  " }))).toBe(
      hashOf(taskDone()),
    );
    expect(hashOf(taskDone({ payload: undefined }))).toBe(hashOf(taskDone()));
  });

  it("qualquer mudança de conteúdo muda o hash (inclusive payload e ator)", () => {
    const base = hashOf(taskDone());
    expect(hashOf(taskDone({ taskId: 11 }))).not.toBe(base);
    expect(hashOf(taskDone({ actorId: 8 }))).not.toBe(base);
    expect(hashOf(taskDone({ payload: { nota: "x" } }))).not.toBe(base);
  });

  it("sinal mal formado ⇒ INVALID_SIGNAL (mesmo erro de decide())", () => {
    expect(() => normalizeSignal(taskDone({ taskRef: "" }))).toThrowError(
      expect.objectContaining({ code: "INVALID_SIGNAL" }),
    );
  });
});
