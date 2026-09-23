import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — Documentos HERDAM o escopo do Processo pai
 * (`GeneratedDocument` não tem campo de responsável próprio). Sem processo
 * vinculado, nega por padrão para escopo não-ALL (mesma regra de
 * "negar por padrão" do resto da rodada). Fase 1.2: a rota chama
 * `requireTenantPermission`.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getGeneratedDoc: vi.fn(),
  getGeneratedDocOwner: vi.fn(),
  deleteGeneratedDoc: vi.fn(),
}));
vi.mock("@/lib/documentos/document-repository", () => repoMock);

const { GET, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "6" }) };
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

describe("GET /api/painel/documentos/[id] — escopo herdado do processo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o processo do documento é de outro responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 55,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 403 quando o documento não tem processo vinculado (nega por padrão)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: null,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 200 quando o processo do documento é do próprio usuário", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 1,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("escopo ALL: 200 mesmo sem processo vinculado", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: null,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("busca sempre filtrada por tenantId (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: null,
    });
    await GET(new NextRequest("http://localhost/x"), params);
    expect(repoMock.getGeneratedDoc).toHaveBeenCalledWith(6, "t1");
    expect(repoMock.getGeneratedDocOwner).toHaveBeenCalledWith(6, "t1");
  });
});

describe("DELETE /api/painel/documentos/[id] — escopo herdado do processo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo DEPARTMENT: exclui quando o responsável do processo está no mesmo departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(1, "DEPARTMENT", [1, 55]),
    );
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 55,
    });
    repoMock.deleteGeneratedDoc.mockResolvedValue(undefined);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(repoMock.deleteGeneratedDoc).toHaveBeenCalledTimes(1);
    expect(repoMock.deleteGeneratedDoc).toHaveBeenCalledWith(6, "t1");
  });
});
