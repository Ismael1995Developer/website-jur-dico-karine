import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fase 1.2 — GET/PATCH/DELETE /api/painel/processos/[id]: `getProcessDetail`
 * já filtra por tenant (um id de outro tenant vira 404, nunca 403 — não
 * confirma a um tenant que o id de outro existe). Escopo (isOwnerInScope)
 * checado depois, sobre o registro já confirmado do tenant certo.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getProcessDetail: vi.fn(),
  updateProcess: vi.fn(),
  deleteProcess: vi.fn(),
}));
vi.mock("@/lib/processos/process-repository", () => repoMock);

const { GET, PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };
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

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/processos/[id]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o processo não existe NESTE tenant (cross-tenant vira 404, nunca 403)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(404);
  });

  it("busca sempre filtrada por tenantId — nunca só o id (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    await GET(new NextRequest("http://localhost/x"), params);
    expect(repoMock.getProcessDetail).toHaveBeenCalledWith(5, "t1");
  });

  it("escopo ASSIGNED: 403 quando o processo é de outro responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 99,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });
});

describe("PATCH /api/painel/processos/[id]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o processo não existe neste tenant — nunca chama updateProcess", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "EDIT"));
    repoMock.getProcessDetail.mockResolvedValue(null);
    const res = await PATCH(makePatchRequest({ area: "civil" }), params);
    expect(res.status).toBe(404);
    expect(repoMock.updateProcess).not.toHaveBeenCalled();
  });

  it("atualiza passando o tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    repoMock.updateProcess.mockResolvedValue({ id: 5 });
    await PATCH(makePatchRequest({ area: "civil" }), params);
    expect(repoMock.updateProcess).toHaveBeenCalledWith(
      5,
      "t1",
      expect.objectContaining({ area: "civil" }),
    );
  });

  it("Rodada 4B.1: processo de CASO tirado do pré-processo pela ficha — o 409 do domínio chega ao cliente", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    repoMock.updateProcess.mockRejectedValue(
      Object.assign(new Error("Este processo pertence ao caso #9."), {
        status: 409,
      }),
    );
    const res = await PATCH(makePatchRequest({ status: "arquivado" }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/caso #9/);
  });
});

describe("DELETE /api/painel/processos/[id]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o processo não existe neste tenant — nunca chama deleteProcess", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "DELETE"));
    repoMock.getProcessDetail.mockResolvedValue(null);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(404);
    expect(repoMock.deleteProcess).not.toHaveBeenCalled();
  });

  it("exclui passando o tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    await DELETE(new NextRequest("http://localhost/x"), params);
    expect(repoMock.deleteProcess).toHaveBeenCalledWith(5, "t1", 1);
  });
});
