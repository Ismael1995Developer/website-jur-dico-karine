import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 — antes desta correção, GET/POST usavam `requireStaff()` (só
 * checava "é da equipe interna", nunca consultava o RBAC granular). Estes
 * testes provam que a rota agora exige `finance:VIEW`/`finance:CREATE` de
 * verdade: sem sessão → 401, sem a permissão → 403, com a permissão → passa.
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
  listEntries: vi.fn(),
  createEntries: vi.fn(),
}));
vi.mock("@/lib/financeiro/finance-repository", () => repoMock);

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
  return new NextRequest("http://localhost/api/painel/financeiro");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/financeiro", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/financeiro — RBAC (BUG-003)", () => {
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
      "finance",
      "VIEW",
    );
    expect(repoMock.listEntries).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem finance:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para finance:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listEntries).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede finance:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listEntries.mockResolvedValue({ entries: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listEntries).toHaveBeenCalledTimes(1);
  });

  it("lista sempre filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listEntries.mockResolvedValue({ entries: [], total: 0 });
    await GET(makeGetRequest());
    expect(repoMock.listEntries).toHaveBeenCalledWith(expect.any(Object), "t1");
  });

  it("POST 403 quando falta finance:CREATE — não chega a criar lançamento", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para finance:create", 403),
    );
    const res = await POST(
      makePostRequest({ type: "receita", description: "x", amount: 100 }),
    );
    expect(res.status).toBe(403);
    expect(repoMock.createEntries).not.toHaveBeenCalled();
  });
});

describe("GET/POST /api/painel/financeiro — entrada estrita (item 10)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
  });

  it("POST com campo desconhecido: 400 nomeando o campo, nada é criado", async () => {
    const res = await POST(
      makePostRequest({
        type: "despesa",
        description: "Aluguel",
        amount: 1000,
        dueDate: "2026-10-05",
        favorecido: "Imobiliária",
      }),
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: "Campo não reconhecido: favorecido.",
    });
    expect(repoMock.createEntries).not.toHaveBeenCalled();
  });

  it("POST já pago: status/paidAt/paidAmount chegam ao repositório", async () => {
    repoMock.createEntries.mockResolvedValue([{ id: 1 }]);
    const res = await POST(
      makePostRequest({
        type: "despesa",
        description: "Aluguel",
        amount: 1000,
        dueDate: "2026-10-05",
        status: "parcial",
        paidAt: "2026-10-05",
        paidAmount: 400,
      }),
    );
    expect(res.status).toBe(201);
    expect(repoMock.createEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "parcial",
        paidAt: "2026-10-05",
        paidAmount: 400,
      }),
      "t1",
      1,
    );
  });

  it("GET com parâmetro desconhecido: 400 (antes era ignorado)", async () => {
    const res = await GET(
      new NextRequest("http://localhost/api/painel/financeiro?ordem=asc"),
    );
    expect(res.status).toBe(400);
    expect(repoMock.listEntries).not.toHaveBeenCalled();
  });

  it("GET repassa sort/order/cursor/includeCanceled validados", async () => {
    repoMock.listEntries.mockResolvedValue({ entries: [], total: 0 });
    await GET(
      new NextRequest(
        "http://localhost/api/painel/financeiro?sort=amount&order=desc&includeCanceled=false",
      ),
    );
    expect(repoMock.listEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        sort: "amount",
        order: "desc",
        includeCanceled: false,
      }),
      "t1",
    );
  });

  it("409 de confirmação chega ao cliente com os avisos", async () => {
    const { ConfirmationRequiredError } = await import(
      "@/lib/financeiro/confirmations"
    );
    repoMock.createEntries.mockRejectedValue(
      new ConfirmationRequiredError([
        { code: "DUPLICATE_PLAN", message: "Parcelamento parecido." },
      ]),
    );
    const res = await POST(
      makePostRequest({
        type: "receita",
        clientId: 1,
        description: "Honorários",
        amount: 800,
        dueDate: "2026-12-10",
        installmentCount: 7,
      }),
    );
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({
      code: "CONFIRMATION_REQUIRED",
      warnings: [{ code: "DUPLICATE_PLAN" }],
    });
  });
});
