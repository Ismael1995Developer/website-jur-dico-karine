import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de um contrato agora checam
 * `isOwnerInScope` contra `Contract.responsibleLawyerId`. Fase 1.2: a rota
 * chama `requireTenantPermission`. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getContract: vi.fn(),
  updateContract: vi.fn(),
}));
vi.mock("@/lib/contracts/repository", () => repoMock);

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "4" }) };
const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string, departmentPeerIds: number[] = []) {
  return {
    user: { id: userId },
    scope,
    tenant: TENANT,
    scopeCtx: { userId, departmentPeerIds },
  };
}

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/contratos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o contrato é de outro advogado responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo DEPARTMENT: passa quando o responsável está no mesmo departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(1, "DEPARTMENT", [1, 55]),
    );
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("busca sempre filtrada por tenantId (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 1 });
    await GET(new NextRequest("http://localhost/x"), params);
    expect(repoMock.getContract).toHaveBeenCalledWith(4, "t1");
  });
});

describe("PATCH /api/painel/contratos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o contrato é de outro advogado — nunca atualiza", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getContract.mockResolvedValue({ responsibleLawyerId: 55 });
    const res = await PATCH(makePatchRequest({ notes: "x" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateContract).not.toHaveBeenCalled();
  });
});
