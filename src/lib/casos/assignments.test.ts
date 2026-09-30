import { describe, expect, it } from "vitest";
import type { WorkflowNode } from "@/lib/workflow/definition/schema";
import {
  assignmentsPayload,
  normalizeCaseAssignments,
  normalizeCasePerson,
} from "./assignments";
import {
  resolveAssigneeFromSnapshot,
  type AssignmentSnapshotEntry,
} from "./assignee";
import { CaseError } from "./errors";
import {
  planTaskReassignments,
  readNodeResponsibility,
  type OpenWorkflowTask,
} from "./workflow-tasks";

/**
 * Regras puras da camada de casos (Rodada 4A): formato dos responsáveis,
 * resolver papel → responsável e reatribuição que preserva delegação manual.
 * Os cenários com banco estão nos *.integration.test.ts.
 */

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof CaseError ? error.code : String(error);
  }
  return null;
};

describe("normalizeCaseAssignments — formato dos responsáveis", () => {
  it("TITULAR User + PROCESSUAL Lawyer + EXECUTOR User; payload canônico só com os presentes", () => {
    const normalized = normalizeCaseAssignments({
      titular: { userId: 1 },
      processual: { lawyerId: 9 },
      executor: { userId: 1 },
    });
    expect(normalized).toEqual({
      TITULAR: { userId: 1 },
      PROCESSUAL: { lawyerId: 9 },
      EXECUTOR: { userId: 1 },
    });
    expect(
      assignmentsPayload(normalizeCaseAssignments({ titular: { userId: 2 } })),
    ).toEqual({
      TITULAR: { userId: 2 },
    });
  });

  it("mesmo User nos três papéis é permitido", () => {
    expect(
      normalizeCaseAssignments({
        titular: { userId: 3 },
        processual: { userId: 3 },
        executor: { userId: 3 },
      }),
    ).toEqual({
      TITULAR: { userId: 3 },
      PROCESSUAL: { userId: 3 },
      EXECUTOR: { userId: 3 },
    });
  });

  it.each([
    ["sem responsáveis", undefined],
    ["TITULAR ausente", { executor: { userId: 1 } }],
    ["TITULAR Lawyer externo", { titular: { lawyerId: 4 } }],
    ["TITULAR com userId e lawyerId", { titular: { userId: 1, lawyerId: 4 } }],
    ["TITULAR com id inválido", { titular: { userId: 0 } }],
    ["TITULAR com id não inteiro", { titular: { userId: 1.5 } }],
    ["campo extra na pessoa", { titular: { userId: 1, nome: "x" } }],
    [
      "papel desconhecido",
      { titular: { userId: 1 }, financeiro: { userId: 2 } },
    ],
    ["EXECUTOR vazio {}", { titular: { userId: 1 }, executor: {} }],
  ])("%s ⇒ CASE_ASSIGNMENT_INVALID", (_label, input) => {
    expect(codeOf(() => normalizeCaseAssignments(input))).toBe(
      "CASE_ASSIGNMENT_INVALID",
    );
  });

  it("PROCESSUAL/EXECUTOR aceitam Lawyer; TITULAR nunca", () => {
    expect(normalizeCasePerson("EXECUTOR", { lawyerId: 7 })).toEqual({
      lawyerId: 7,
    });
    expect(normalizeCasePerson("PROCESSUAL", { lawyerId: 7 })).toEqual({
      lawyerId: 7,
    });
    expect(codeOf(() => normalizeCasePerson("TITULAR", { lawyerId: 7 }))).toBe(
      "CASE_ASSIGNMENT_INVALID",
    );
  });
});

const entry = (
  role: AssignmentSnapshotEntry["role"],
  person: { userId: number; active?: boolean } | { lawyerId: number },
  id = 100,
): AssignmentSnapshotEntry =>
  "userId" in person
    ? {
        id,
        role,
        userId: person.userId,
        lawyerId: null,
        userActive: person.active ?? true,
      }
    : { id, role, userId: null, lawyerId: person.lawyerId, userActive: false };

describe("resolveAssigneeFromSnapshot — papel → responsável (nunca inventa id)", () => {
  const titular = entry("TITULAR", { userId: 1 }, 1);

  it("papel com User ativo ⇒ ele (ROLE)", () => {
    expect(
      resolveAssigneeFromSnapshot(
        [titular, entry("EXECUTOR", { userId: 2 })],
        "EXECUTOR",
      ),
    ).toEqual({ responsibleId: 2, via: "ROLE" });
  });

  it("papel com Lawyer externo ⇒ TITULAR, com o externo informado", () => {
    expect(
      resolveAssigneeFromSnapshot(
        [titular, entry("EXECUTOR", { lawyerId: 9 })],
        "EXECUTOR",
      ),
    ).toEqual({
      responsibleId: 1,
      via: "TITULAR_FALLBACK",
      reason: "ROLE_EXTERNAL",
      external: { lawyerId: 9 },
    });
  });

  it("papel com User inativo ⇒ TITULAR", () => {
    expect(
      resolveAssigneeFromSnapshot(
        [titular, entry("EXECUTOR", { userId: 2, active: false })],
        "EXECUTOR",
      ),
    ).toEqual({
      responsibleId: 1,
      via: "TITULAR_FALLBACK",
      reason: "ROLE_INACTIVE",
    });
  });

  it("papel vazio ⇒ TITULAR", () => {
    expect(resolveAssigneeFromSnapshot([titular], "PROCESSUAL")).toEqual({
      responsibleId: 1,
      via: "TITULAR_FALLBACK",
      reason: "ROLE_EMPTY",
    });
  });

  it("sem TITULAR válido ⇒ null (UNASSIGNED), nunca outro usuário qualquer", () => {
    expect(resolveAssigneeFromSnapshot([], "EXECUTOR")).toEqual({
      responsibleId: null,
      via: "UNASSIGNED",
      reason: "ROLE_EMPTY",
    });
    expect(
      resolveAssigneeFromSnapshot(
        [
          entry("TITULAR", { userId: 1, active: false }),
          entry("EXECUTOR", { lawyerId: 9 }),
        ],
        "EXECUTOR",
      ),
    ).toEqual({
      responsibleId: null,
      via: "UNASSIGNED",
      reason: "ROLE_EXTERNAL",
      external: { lawyerId: 9 },
    });
  });
});

const taskNode = (metadata?: Record<string, unknown>) =>
  ({
    key: "FAZER",
    type: "TASK",
    label: "Fazer",
    boardColumn: "X",
    task: { title: "Fazer" },
    transitions: [{ on: "TASK_COMPLETED", to: "FIM" }],
    ...(metadata && { metadata }),
  }) as unknown as WorkflowNode;

describe("readNodeResponsibility — metadata do nó", () => {
  it("lê capability e assigneeRole", () => {
    expect(
      readNodeResponsibility(
        taskNode({ capability: "TASK_EXECUTE", assigneeRole: "EXECUTOR" }),
      ),
    ).toEqual({ capability: "TASK_EXECUTE", assigneeRole: "EXECUTOR" });
  });

  it.each([
    ["sem metadata", undefined],
    ["papel desconhecido", { capability: "X", assigneeRole: "FINANCEIRO" }],
    ["sem capability", { assigneeRole: "EXECUTOR" }],
  ])("%s ⇒ STATE_INCONSISTENT (nunca adivinha papel)", (_label, metadata) => {
    expect(() => readNodeResponsibility(taskNode(metadata))).toThrow(
      expect.objectContaining({ code: "STATE_INCONSISTENT" }),
    );
  });
});

describe("planTaskReassignments — só a atribuição automática muda", () => {
  const before = [
    entry("TITULAR", { userId: 1 }, 1),
    entry("EXECUTOR", { userId: 2 }, 2),
  ];
  const after = [
    entry("TITULAR", { userId: 1 }, 1),
    entry("EXECUTOR", { userId: 3 }, 3),
  ];
  const task = (
    actionId: number,
    responsibleId: number | null,
    role = "EXECUTOR",
  ) =>
    ({
      actionId,
      instanceId: 10,
      responsibleId,
      assigneeRole: role,
    }) as OpenWorkflowTask;

  it("tarefa ainda com o EXECUTOR antigo ⇒ vai para o novo; delegada manualmente ⇒ fica", () => {
    expect(
      planTaskReassignments([task(1, 2), task(2, 5)], before, after),
    ).toEqual([{ actionId: 1, from: 2, to: 3 }]);
  });

  it("papel de outro tipo não muda", () => {
    expect(
      planTaskReassignments([task(1, 1, "TITULAR")], before, after),
    ).toEqual([]);
  });

  it("fallback: tarefa do EXECUTOR que caíra no TITULAR vai para o novo TITULAR", () => {
    const beforeT = [entry("TITULAR", { userId: 1 }, 1)];
    const afterT = [entry("TITULAR", { userId: 4 }, 4)];
    expect(planTaskReassignments([task(1, 1)], beforeT, afterT)).toEqual([
      { actionId: 1, from: 1, to: 4 },
    ]);
  });

  it("tarefa sem responsável (UNASSIGNED) ganha o responsável quando ele aparece", () => {
    expect(
      planTaskReassignments(
        [task(1, null)],
        [],
        [entry("TITULAR", { userId: 1 }, 1)],
      ),
    ).toEqual([{ actionId: 1, from: null, to: 1 }]);
  });
});
