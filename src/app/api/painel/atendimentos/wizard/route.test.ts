import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** BUG-013 — a rota não pode virar atalho: exige a mesma permissão que o
 * endpoint individual de cada módulo já exige, conforme o que o payload
 * pede para criar (cliente novo / processo / lançamento financeiro). */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requirePermission: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);

// Workflow Rodada 1: o tenant vem de requireTenantPermission (membership no
// servidor) e é repassado ao wizard — nunca do corpo da requisição.
const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const wizardMock = vi.hoisted(() => ({
  runAttendanceWizard: vi.fn(),
  AttendanceWizardError: class extends Error {
    status: number;
    issues?: unknown;
    constructor(message: string, status = 400, issues?: unknown) {
      super(message);
      this.status = status;
      this.issues = issues;
    }
  },
}));
vi.mock("@/lib/atendimentos/wizard", () => wizardMock);

const { POST } = await import("./route");

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/atendimentos/wizard", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/atendimentos/wizard — BUG-013 (permissões)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.requirePermission.mockResolvedValue({
      user: { id: 9 },
      scope: "ALL",
    });
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      scope: "ALL",
      tenant: { tenantId: "karine" },
      scopeCtx: { userId: 9, departmentPeerIds: [] },
    });
  });

  it("exige attendances:CREATE sempre (já resolvendo o tenant)", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        attendance: { area: "civil" },
      }),
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "attendances",
      "CREATE",
    );
  });

  it("repassa ao wizard o tenant resolvido no servidor — tenantId do corpo é ignorado", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    const body = {
      tenantId: "outro-tenant",
      client: { mode: "existing", id: 1 },
      attendance: { area: "civil" },
    };

    const res = await POST(makeRequest(body));

    expect(res.status).toBe(201);
    expect(wizardMock.runAttendanceWizard).toHaveBeenCalledWith(
      body,
      9,
      "karine",
    );
  });

  it("usuário sem workspace (tenant) ativo: 403 e o wizard nunca roda", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new authMock.AuthError(
        "Usuário sem nenhum workspace (tenant) ativo.",
        403,
      ),
    );

    const res = await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        attendance: { area: "civil" },
      }),
    );

    expect(res.status).toBe(403);
    expect(wizardMock.runAttendanceWizard).not.toHaveBeenCalled();
  });

  it("cliente novo: exige TAMBÉM clients:CREATE", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "new", data: { name: "X" } },
        attendance: { area: "civil" },
      }),
    );
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "clients",
      "CREATE",
    );
  });

  it("cliente EXISTENTE: não exige clients:CREATE", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        attendance: { area: "civil" },
      }),
    );
    expect(authMock.requirePermission).not.toHaveBeenCalledWith(
      "clients",
      "CREATE",
    );
  });

  it("com processo no payload: exige processes:CREATE; sem falta essa permissão, 403 e nunca chama o wizard", async () => {
    authMock.requirePermission.mockImplementation(async (resource: string) => {
      if (resource === "processes") {
        throw new authMock.AuthError("Acesso negado", 403);
      }
      return { user: { id: 9 }, scope: "ALL" };
    });

    const res = await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        process: { processNumber: "1" },
        attendance: { area: "civil" },
      }),
    );

    expect(res.status).toBe(403);
    expect(wizardMock.runAttendanceWizard).not.toHaveBeenCalled();
  });

  it("propaga o status do AttendanceWizardError (ex.: 404 cliente não encontrado)", async () => {
    wizardMock.runAttendanceWizard.mockRejectedValue(
      new wizardMock.AttendanceWizardError("Cliente não encontrado.", 404),
    );

    const res = await POST(
      makeRequest({
        client: { mode: "existing", id: 999 },
        attendance: { area: "civil" },
      }),
    );
    expect(res.status).toBe(404);
  });
});
