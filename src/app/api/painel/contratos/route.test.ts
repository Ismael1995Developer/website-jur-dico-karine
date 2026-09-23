import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `contratos` usava `requireStaff()`. Prova que
 * agora exige `contracts:VIEW`/`contracts:CREATE` de verdade. Fase 1.2: a
 * rota chama `requireTenantPermission`.
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listContractsByClient: vi.fn(),
  signContract: vi.fn(),
}));
vi.mock("@/lib/contracts/repository", () => repoMock);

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
  return new NextRequest("http://localhost/api/painel/contratos?clientId=1");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/contratos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/contratos — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "contracts",
      "VIEW",
    );
    expect(repoMock.listContractsByClient).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem contracts:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para contracts:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listContractsByClient).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede contracts:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listContractsByClient.mockResolvedValue([]);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listContractsByClient).toHaveBeenCalledTimes(1);
    expect(repoMock.listContractsByClient).toHaveBeenCalledWith(
      1,
      "t1",
      undefined,
    );
  });

  it("POST 403 quando falta contracts:CREATE — não chega a assinar", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para contracts:create", 403),
    );
    const res = await POST(makePostRequest({ clientId: 1 }));
    expect(res.status).toBe(403);
    expect(repoMock.signContract).not.toHaveBeenCalled();
  });
});
