import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 — antes desta correção, GET/POST usavam `requireAuth()` (só
 * checava "está logado", sem nenhuma checagem de permissão — o caso mais
 * grave citado na auditoria: qualquer conta autenticada acessava/criava
 * clientes, mesmo sem clients:VIEW/CREATE). Prova que agora exige RBAC.
 *
 * Fase 1.2: a rota chama `requireTenantPermission` (não mais
 * `requirePermission` direto).
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listClients: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock("@/lib/clientes/client-repository", () => repoMock);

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
  return new NextRequest("http://localhost/api/painel/clientes");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/clientes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/clientes — RBAC (BUG-003)", () => {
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
      "clients",
      "VIEW",
    );
    expect(repoMock.listClients).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem clients:VIEW — caso real da auditoria (BUG-003)", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para clients:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listClients).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede clients:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listClients.mockResolvedValue({ clients: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listClients).toHaveBeenCalledTimes(1);
  });

  it("lista sempre filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listClients.mockResolvedValue({ clients: [], total: 0 });
    await GET(makeGetRequest());
    expect(repoMock.listClients).toHaveBeenCalledWith(
      expect.any(Object),
      "t1",
      undefined,
    );
  });

  it("POST 403 quando falta clients:CREATE", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para clients:create", 403),
    );
    const res = await POST(makePostRequest({ name: "Fulano", type: "PF" }));
    expect(res.status).toBe(403);
    expect(repoMock.createClient).not.toHaveBeenCalled();
  });

  it("POST cria o cliente com o tenantId resolvido no servidor, nunca o do body", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.createClient.mockResolvedValue({ id: 1 });
    // um cliente malicioso tentando forjar tenantId no corpo — Zod já
    // descarta o campo (não declarado no schema), mas o teste prova que a
    // rota nunca lê tenantId do body de qualquer forma.
    await POST(
      makePostRequest({ name: "Fulano", type: "PF", tenantId: "outro-tenant" }),
    );
    expect(repoMock.createClient).toHaveBeenCalledWith(
      expect.not.objectContaining({ tenantId: "outro-tenant" }),
      "t1",
      1,
    );
  });
});
