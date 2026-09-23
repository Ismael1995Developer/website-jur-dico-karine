import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fase 1.2 — GET/POST /api/painel/processos agora resolvem tenant via
 * `requireTenantPermission` (nunca aceitam tenantId do request) e a listagem
 * é sempre filtrada por `tenantId` na query.
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listProcesses: vi.fn(),
  createProcess: vi.fn(),
}));
vi.mock("@/lib/processos/process-repository", () => repoMock);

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
  return new NextRequest("http://localhost/api/painel/processos");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/processos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/processos", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 quando não autenticado", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(repoMock.listProcesses).not.toHaveBeenCalled();
  });

  it("lista sempre filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listProcesses.mockResolvedValue({ processes: [], total: 0 });
    await GET(makeGetRequest());
    expect(repoMock.listProcesses).toHaveBeenCalledWith(
      expect.any(Object),
      "t1",
      undefined,
    );
  });

  it("POST cria com o tenantId resolvido no servidor, nunca do body", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.createProcess.mockResolvedValue({ id: 1 });
    await POST(
      makePostRequest({
        clientId: 1,
        area: "civil",
        status: "pre_protocolo",
        tenantId: "outro-tenant",
      }),
    );
    expect(repoMock.createProcess).toHaveBeenCalledWith(
      expect.not.objectContaining({ tenantId: "outro-tenant" }),
      "t1",
      1,
    );
  });
});
