import { describe, expect, it } from "vitest";
import {
  attendanceScopeWhere,
  clientScopeWhere,
  deadlineScopeWhere,
  hearingScopeWhere,
  isOwnerInScope,
  processScopeWhere,
  type ScopeContext,
} from "./scope-filters";

const ctx: ScopeContext = { userId: 7, departmentPeerIds: [7, 8, 9] };

describe("processScopeWhere", () => {
  it("ALL não filtra nada (undefined = sem where adicional)", () => {
    expect(processScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento (inclui o próprio usuário)", () => {
    expect(processScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleLawyerId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED restringe ao próprio usuário — Processo não tem noção de 'atribuído' separada de responsável", () => {
    expect(processScopeWhere("ASSIGNED", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
  });

  it("SELF restringe ao próprio usuário", () => {
    expect(processScopeWhere("SELF", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
  });

  it("DEPARTMENT sem colegas ainda restringe à lista recebida (nunca vira ALL por engano)", () => {
    const solo: ScopeContext = { userId: 7, departmentPeerIds: [7] };
    expect(processScopeWhere("DEPARTMENT", solo)).toEqual({
      responsibleLawyerId: { in: [7] },
    });
  });
});

describe("clientScopeWhere (Fase 1.2 — conecta Client.responsibleLawyerId ao RBAC)", () => {
  it("ALL não filtra nada", () => {
    expect(clientScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento", () => {
    expect(clientScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleLawyerId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED/SELF restringem ao próprio usuário", () => {
    expect(clientScopeWhere("ASSIGNED", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
    expect(clientScopeWhere("SELF", ctx)).toEqual({ responsibleLawyerId: 7 });
  });
});

describe("attendanceScopeWhere (Fase 1.2 — conecta Attendance.responsibleLawyerId ao RBAC)", () => {
  it("ALL não filtra nada", () => {
    expect(attendanceScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento", () => {
    expect(attendanceScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleLawyerId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED/SELF restringem ao próprio usuário", () => {
    expect(attendanceScopeWhere("ASSIGNED", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
    expect(attendanceScopeWhere("SELF", ctx)).toEqual({
      responsibleLawyerId: 7,
    });
  });
});

describe("deadlineScopeWhere", () => {
  it("ALL não filtra nada", () => {
    expect(deadlineScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento", () => {
    expect(deadlineScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED restringe ao próprio usuário", () => {
    expect(deadlineScopeWhere("ASSIGNED", ctx)).toEqual({ responsibleId: 7 });
  });

  it("SELF restringe ao próprio usuário", () => {
    expect(deadlineScopeWhere("SELF", ctx)).toEqual({ responsibleId: 7 });
  });
});

describe("hearingScopeWhere", () => {
  it("ALL não filtra nada", () => {
    expect(hearingScopeWhere("ALL", ctx)).toBeUndefined();
  });

  it("DEPARTMENT restringe aos pares do departamento", () => {
    expect(hearingScopeWhere("DEPARTMENT", ctx)).toEqual({
      responsibleId: { in: [7, 8, 9] },
    });
  });

  it("ASSIGNED restringe ao próprio usuário", () => {
    expect(hearingScopeWhere("ASSIGNED", ctx)).toEqual({ responsibleId: 7 });
  });

  it("SELF restringe ao próprio usuário", () => {
    expect(hearingScopeWhere("SELF", ctx)).toEqual({ responsibleId: 7 });
  });
});

describe("isOwnerInScope", () => {
  it("ALL sempre autoriza, mesmo sem dono", () => {
    expect(isOwnerInScope("ALL", null, ctx)).toBe(true);
    expect(isOwnerInScope("ALL", 999, ctx)).toBe(true);
  });

  it("DEPARTMENT autoriza dono que é par do departamento", () => {
    expect(isOwnerInScope("DEPARTMENT", 8, ctx)).toBe(true);
  });

  it("DEPARTMENT nega dono fora do departamento", () => {
    expect(isOwnerInScope("DEPARTMENT", 999, ctx)).toBe(false);
  });

  it("DEPARTMENT nega quando não há dono (registro não atribuído)", () => {
    expect(isOwnerInScope("DEPARTMENT", null, ctx)).toBe(false);
  });

  it("ASSIGNED/SELF autorizam só o próprio usuário", () => {
    expect(isOwnerInScope("ASSIGNED", 7, ctx)).toBe(true);
    expect(isOwnerInScope("SELF", 7, ctx)).toBe(true);
    expect(isOwnerInScope("ASSIGNED", 8, ctx)).toBe(false);
  });

  it("nega quando não há dono e o escopo não é ALL", () => {
    expect(isOwnerInScope("SELF", null, ctx)).toBe(false);
    expect(isOwnerInScope("ASSIGNED", null, ctx)).toBe(false);
  });
});
