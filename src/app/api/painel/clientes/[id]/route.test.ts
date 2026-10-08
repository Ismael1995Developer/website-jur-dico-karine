import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Item 14 — a chave de agente pode ARQUIVAR o cliente que ELA criou por
 * engano, desde que sem nenhum vínculo, mesmo sem clients:EDIT ou fora do
 * escopo. Excluir, nunca. Todo o resto segue a regra normal.
 */

function authError(message: string, status: number): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({
  requireTenantPermission: vi.fn(),
  requireTenant: vi.fn(),
}));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getClient: vi.fn(),
  updateClient: vi.fn(),
  deleteClient: vi.fn(),
  countClientDependents: vi.fn(),
}));
vi.mock("@/lib/clientes/client-repository", () => repoMock);

const { PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "102" }) };
const TENANT = { tenantId: "t1" };
const AGENT = { id: 50, kind: "AI", via: "api-key" };
const HUMAN = { id: 7, kind: "HUMAN", via: "session" };

function denyPermission() {
  tenantMock.requireTenantPermission.mockRejectedValue(
    authError("Acesso negado", 403),
  );
}

function makePatch(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const del = () =>
  DELETE(new NextRequest("http://localhost/x", { method: "DELETE" }), params);

describe("DELETE /api/painel/clientes/[id] — agente não exclui cliente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repoMock.deleteClient.mockResolvedValue(undefined);
  });

  it("agente sem clients:DELETE: 403 mesmo sendo o criador e sem vínculos", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 50 });
    repoMock.countClientDependents.mockResolvedValue(0);
    const res = await del();
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenant).not.toHaveBeenCalled();
    expect(repoMock.deleteClient).not.toHaveBeenCalled();
  });

  it("agente com permissão mas fora do escopo: 403, sem exceção de criador", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: AGENT,
      tenant: TENANT,
      scope: "ASSIGNED",
      scopeCtx: { userId: 50, departmentPeerIds: [] },
    });
    repoMock.getClient.mockResolvedValue({
      id: 102,
      createdById: 50,
      responsibleLawyerId: null,
    });
    const res = await del();
    expect(res.status).toBe(403);
    expect(repoMock.deleteClient).not.toHaveBeenCalled();
  });

  it("com clients:DELETE e escopo: exclui como sempre", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: HUMAN,
      tenant: TENANT,
      scope: "ALL",
      scopeCtx: { userId: 7, departmentPeerIds: [] },
    });
    repoMock.getClient.mockResolvedValue({ id: 102, responsibleLawyerId: 1 });
    const res = await del();
    expect(res.status).toBe(200);
    expect(repoMock.deleteClient).toHaveBeenCalledWith(102, "t1", 7);
  });

  it("não autenticado continua 401", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      authError("Não autenticado", 401),
    );
    const res = await del();
    expect(res.status).toBe(401);
  });
});

describe("PATCH /api/painel/clientes/[id] — arquivar pelo agente criador", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repoMock.updateClient.mockResolvedValue({ id: 102, isActive: false });
  });

  it("agente sem clients:EDIT arquiva ({isActive:false}) o próprio cliente sem vínculos", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 50 });
    repoMock.countClientDependents.mockResolvedValue(0);
    const res = await PATCH(makePatch({ isActive: false }), params);
    expect(res.status).toBe(200);
    expect(repoMock.updateClient).toHaveBeenCalledWith(102, "t1", {
      isActive: false,
    });
  });

  it("qualquer outra edição pelo mesmo caminho: 403 (a exceção é só arquivar)", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 50 });
    repoMock.countClientDependents.mockResolvedValue(0);
    const res = await PATCH(
      makePatch({ isActive: false, name: "Outro nome" }),
      params,
    );
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenant).not.toHaveBeenCalled();
    expect(repoMock.updateClient).not.toHaveBeenCalled();
  });

  it("cliente com vínculo (ex.: lançamentos 290-292): 403, nada arquivado", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 50 });
    repoMock.countClientDependents.mockResolvedValue(3);
    const res = await PATCH(makePatch({ isActive: false }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateClient).not.toHaveBeenCalled();
  });

  it("cliente criado por outra pessoa: 403", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 7 });
    const res = await PATCH(makePatch({ isActive: false }), params);
    expect(res.status).toBe(403);
    expect(repoMock.countClientDependents).not.toHaveBeenCalled();
  });

  it("usuário humano sem permissão não ganha a exceção", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: HUMAN, tenant: TENANT });
    repoMock.getClient.mockResolvedValue({ id: 102, createdById: 7 });
    const res = await PATCH(makePatch({ isActive: false }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateClient).not.toHaveBeenCalled();
  });

  it("cliente de outro tenant: 404", async () => {
    denyPermission();
    tenantMock.requireTenant.mockResolvedValue({ user: AGENT, tenant: TENANT });
    repoMock.getClient.mockResolvedValue(null);
    const res = await PATCH(makePatch({ isActive: false }), params);
    expect(res.status).toBe(404);
  });

  it("reativar (isActive:true) não entra na exceção", async () => {
    denyPermission();
    const res = await PATCH(makePatch({ isActive: true }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateClient).not.toHaveBeenCalled();
  });

  it("usuário com permissão e escopo: edita normalmente", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: HUMAN,
      tenant: TENANT,
      scope: "ALL",
      scopeCtx: { userId: 7, departmentPeerIds: [] },
    });
    repoMock.getClient.mockResolvedValue({ id: 102, responsibleLawyerId: 1 });
    repoMock.updateClient.mockResolvedValue({ id: 102 });
    const res = await PATCH(makePatch({ notes: "ok" }), params);
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenant).not.toHaveBeenCalled();
  });
});
