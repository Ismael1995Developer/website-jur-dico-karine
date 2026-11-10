import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `acoes` usava `requireStaff()` (só checava "é da
 * equipe interna", nunca o RBAC granular). Prova que agora exige
 * `actions:VIEW`/`actions:CREATE` de verdade.
 */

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
const { AuthError: FakeAuthError } = authMock;

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const repoMock = vi.hoisted(() => ({
  listLegalActions: vi.fn(),
  createLegalAction: vi.fn(),
}));
vi.mock("@/lib/acoes/repository", () => repoMock);

const tenantMock = vi.hoisted(() => ({ resolveTenantContext: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/acoes");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/acoes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/acoes — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith("actions", "VIEW");
    expect(repoMock.listLegalActions).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem actions:VIEW", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para actions:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listLegalActions).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede actions:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listLegalActions).toHaveBeenCalledTimes(1);
  });

  it("escopo ASSIGNED: passa where.responsibleId = usuário logado para o repositório", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 7 },
      scope: "ASSIGNED",
    });
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listLegalActions.mock.calls[0][1];
    expect(scopeWhere).toEqual({ responsibleId: 7 });
  });

  it("escopo DEPARTMENT: passa where.responsibleId IN os pares do departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 7 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([7, 8]);
    repoMock.listLegalActions.mockResolvedValue({ actions: [], total: 0 });
    await GET(makeGetRequest());
    const scopeWhere = repoMock.listLegalActions.mock.calls[0][1];
    expect(scopeWhere).toEqual({ responsibleId: { in: [7, 8] } });
  });

  it("POST 403 quando falta actions:CREATE — não chega a criar", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para actions:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ title: "x" }));
    expect(res.status).toBe(403);
    expect(repoMock.createLegalAction).not.toHaveBeenCalled();
  });

  const validBody = {
    title: "Ação nova",
    actionType: "Reclamatória trabalhista",
    clientId: 7,
  };

  it("POST grava o escritório da ação (Dashboard passa a contá-la)", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 3, apiKeyTenantId: null },
      scope: "ALL",
    });
    tenantMock.resolveTenantContext.mockResolvedValue({ tenantId: "karine" });
    repoMock.createLegalAction.mockResolvedValue({ id: 99 });

    const res = await POST(makePostRequest(validBody));

    expect(res.status).toBe(201);
    expect(tenantMock.resolveTenantContext).toHaveBeenCalledWith(3, {
      pinnedTenantId: null,
    });
    expect(repoMock.createLegalAction).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Ação nova", clientId: 7 }),
      3,
      undefined,
      { tenantId: "karine" },
    );
  });

  it("POST sem workspace resolvível: cria como antes (tenantId nulo), não bloqueia", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 3, apiKeyTenantId: null },
      scope: "ALL",
    });
    tenantMock.resolveTenantContext.mockRejectedValue(
      new FakeAuthError("Usuário sem nenhum workspace (tenant) ativo.", 403),
    );
    repoMock.createLegalAction.mockResolvedValue({ id: 100 });

    const res = await POST(makePostRequest(validBody));

    expect(res.status).toBe(201);
    expect(repoMock.createLegalAction).toHaveBeenCalledWith(
      expect.any(Object),
      3,
      undefined,
      { tenantId: null },
    );
  });
});
