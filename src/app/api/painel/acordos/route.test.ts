import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — GET de acordos agora aplica escopo via
 * `Agreement.responsibleId` (antes não filtrava nada — deferido na Onda 0).
 * Fase 1.2: a rota chama `requireTenantPermission`.
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listAgreements: vi.fn(),
  createAgreement: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { GET, POST } = await import("./route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string) {
  return {
    user: { id: userId },
    scope,
    tenant: TENANT,
    scopeCtx: { userId, departmentPeerIds: [] },
  };
}

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/acordos");
}

describe("GET /api/painel/acordos — RBAC ação+escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 quando não autenticado", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(repoMock.listAgreements).not.toHaveBeenCalled();
  });

  it("lista sempre filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listAgreements.mockResolvedValue({
      agreements: [],
      total: 0,
      totals: {},
    });
    await GET(makeGetRequest());
    expect(repoMock.listAgreements).toHaveBeenCalledWith(
      expect.any(Object),
      "t1",
      undefined,
    );
  });

  it("escopo ALL: não passa filtro de responsibleId", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listAgreements.mockResolvedValue({
      agreements: [],
      total: 0,
      totals: {},
    });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listAgreements.mock.calls[0][2];
    expect(scopeWhere).toBeUndefined();
  });

  it("escopo ASSIGNED: passa responsibleId = usuário logado", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    repoMock.listAgreements.mockResolvedValue({
      agreements: [],
      total: 0,
      totals: {},
    });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listAgreements.mock.calls[0][2];
    expect(scopeWhere).toEqual({ responsibleId: 7 });
  });
});

describe("POST /api/painel/acordos — RBAC", () => {
  beforeEach(() => vi.clearAllMocks());

  it("403 quando falta agreements:CREATE", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para agreements:create", 403),
    );
    const res = await POST(
      new NextRequest("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(403);
    expect(repoMock.createAgreement).not.toHaveBeenCalled();
  });
});

describe("POST /api/painel/acordos — item 13: parceiros", () => {
  beforeEach(() => vi.clearAllMocks());

  function makePostRequest(body: unknown) {
    return new NextRequest("http://localhost/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  const body = {
    clientId: 1,
    processId: 9,
    installments: [{ dueDate: "2026-11-10", baseAmount: 1000 }],
    partners: [{ lawyerId: 4 }],
  };

  it("com parceiro e sem processes:EDIT: 403, acordo não é criado", async () => {
    tenantMock.requireTenantPermission.mockImplementation(
      async (resource: string) => {
        if (resource === "processes")
          throw makeAuthError("Acesso negado: processes:edit", 403);
        return ctx(1, "ALL");
      },
    );
    const res = await POST(makePostRequest(body));
    expect(res.status).toBe(403);
    expect(repoMock.createAgreement).not.toHaveBeenCalled();
  });

  it("com as duas permissões: cria com os parceiros", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.createAgreement.mockResolvedValue({ id: 10 });
    const res = await POST(makePostRequest(body));
    expect(res.status).toBe(201);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
    expect(repoMock.createAgreement.mock.calls[0][0].partners).toEqual([
      { lawyerId: 4 },
    ]);
  });
});
