import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fase 1.2S — POST /api/auth/switch-tenant nunca aceita `tenantId` do corpo
 * como autoridade: só grava o cookie de tenant ativo depois de confirmar uma
 * `TenantMembership` REAL do usuário autenticado. Tentar "trocar" para um
 * tenant ao qual não pertence é sempre 403, nunca troca o cookie.
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requireSessionAuth: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);

const tenantMembershipMock = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenantMembership: tenantMembershipMock },
}));

const setActiveTenantCookie = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tenant/context", () => ({ setActiveTenantCookie }));

const { POST } = await import("./route");

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/auth/switch-tenant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/switch-tenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 quando não autenticado", async () => {
    authMock.requireSessionAuth.mockRejectedValue(
      new authMock.AuthError("Não autenticado", 401),
    );
    const res = await POST(makeRequest({ tenantId: "karine" }));
    expect(res.status).toBe(401);
    expect(setActiveTenantCookie).not.toHaveBeenCalled();
  });

  it("400 quando tenantId não é informado", async () => {
    authMock.requireSessionAuth.mockResolvedValue({ id: 1 });
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
    expect(setActiveTenantCookie).not.toHaveBeenCalled();
  });

  it("403 quando o usuário não tem TenantMembership ativa naquele tenant — nunca troca o cookie (regra absoluta: tenantId do corpo nunca é autoridade)", async () => {
    authMock.requireSessionAuth.mockResolvedValue({ id: 1 });
    tenantMembershipMock.findFirst.mockResolvedValue(null);
    const res = await POST(makeRequest({ tenantId: "tenant-de-outro" }));
    expect(res.status).toBe(403);
    expect(setActiveTenantCookie).not.toHaveBeenCalled();
  });

  it("a busca de membership é sempre filtrada por userId + tenantId + active — nunca só tenantId", async () => {
    authMock.requireSessionAuth.mockResolvedValue({ id: 1 });
    tenantMembershipMock.findFirst.mockResolvedValue(null);
    await POST(makeRequest({ tenantId: "karine" }));
    const where = tenantMembershipMock.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({
      userId: 1,
      tenantId: "karine",
      active: true,
    });
  });

  it("200 e grava o cookie quando a membership é válida", async () => {
    authMock.requireSessionAuth.mockResolvedValue({ id: 1 });
    tenantMembershipMock.findFirst.mockResolvedValue({
      id: "m1",
      role: "owner",
      tenant: {
        id: "karine",
        slug: "karine",
        name: "Karine Paulino Advocacia",
      },
    });
    const res = await POST(makeRequest({ tenantId: "karine" }));
    expect(res.status).toBe(200);
    expect(setActiveTenantCookie).toHaveBeenCalledWith("karine");
    const body = await res.json();
    expect(body.tenant.tenantId).toBe("karine");
  });
});
