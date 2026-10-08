import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fase 1.2 — testes de unidade do Tenant Context (resolução de tenant ativo,
 * regra de auto-seleção com 1 membership, exigência de seleção com >1, e
 * `requireTenantPermission` combinando RBAC + tenant + escopo).
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireAuth: vi.fn(),
    requirePermission: vi.fn(),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const tenantMembershipMock = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenantMembership: tenantMembershipMock },
}));

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const cookieStoreMock = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
}));

const {
  resolveTenantContext,
  requireTenant,
  requireTenantPermission,
  setActiveTenantCookie,
  clearActiveTenantCookie,
  isPlatformAdmin,
  TenantSelectionRequiredError,
} = await import("./context");

function membership(tenantId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `m-${tenantId}`,
    tenantId,
    role: "member",
    tenant: { id: tenantId, slug: tenantId, name: `Tenant ${tenantId}` },
    ...overrides,
  };
}

describe("resolveTenantContext", () => {
  beforeEach(() => vi.clearAllMocks());

  it("0 memberships ativos → AuthError 403", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([]);
    await expect(resolveTenantContext(1)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("1 membership ativo → seleciona automaticamente, sem olhar cookie", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const tenant = await resolveTenantContext(1);
    expect(tenant.tenantId).toBe("karine");
    expect(cookieStoreMock.get).not.toHaveBeenCalled();
  });

  it(">1 memberships + cookie válido → usa o tenant do cookie", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue({ value: "tenant-b" });
    const tenant = await resolveTenantContext(1);
    expect(tenant.tenantId).toBe("tenant-b");
  });

  it(">1 memberships + cookie apontando para tenant ao qual o usuário NÃO pertence → ignora o cookie, exige seleção (nunca confia cegamente)", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue({ value: "tenant-outro-nao-membro" });
    await expect(resolveTenantContext(1)).rejects.toBeInstanceOf(
      TenantSelectionRequiredError,
    );
  });

  it(">1 memberships + sem cookie → TenantSelectionRequiredError com a lista de opções", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue(undefined);
    try {
      await resolveTenantContext(1);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(TenantSelectionRequiredError);
      const err = error as InstanceType<typeof TenantSelectionRequiredError>;
      expect(err.memberships.map((m) => m.tenantId).sort()).toEqual([
        "karine",
        "tenant-b",
      ]);
    }
  });

  it("só considera membership ACTIVE e tenant ACTIVE — via where da própria query", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    await resolveTenantContext(1);
    const where = tenantMembershipMock.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      userId: 1,
      active: true,
      tenant: { status: "ACTIVE" },
    });
  });
});

describe("requireTenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("combina requireAuth + resolveTenantContext (reaproveita, não duplica)", async () => {
    authMock.requireAuth.mockResolvedValue({ id: 9 });
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const { user, tenant } = await requireTenant();
    expect(user.id).toBe(9);
    expect(tenant.tenantId).toBe("karine");
  });
});

describe("requireTenantPermission", () => {
  beforeEach(() => vi.clearAllMocks());

  it("combina requirePermission (RBAC) + tenant — nunca troca a ordem por engano", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 9 },
      scope: "ALL",
    });
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const result = await requireTenantPermission("clients", "VIEW");
    expect(authMock.requirePermission).toHaveBeenCalledWith("clients", "VIEW");
    expect(result.tenant.tenantId).toBe("karine");
    expect(result.scope).toBe("ALL");
  });

  it("scope ALL/ASSIGNED/SELF: nunca busca departmentPeerIds (evita query desnecessária)", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 9 },
      scope: "ASSIGNED",
    });
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    const result = await requireTenantPermission("clients", "VIEW");
    expect(permRepoMock.getDepartmentPeerIds).not.toHaveBeenCalled();
    expect(result.scopeCtx).toEqual({ userId: 9, departmentPeerIds: [] });
  });

  it("scope DEPARTMENT: resolve departmentPeerIds", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 9 },
      scope: "DEPARTMENT",
    });
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([9, 10]);
    const result = await requireTenantPermission("clients", "VIEW");
    expect(permRepoMock.getDepartmentPeerIds).toHaveBeenCalledWith(9);
    expect(result.scopeCtx.departmentPeerIds).toEqual([9, 10]);
  });

  it("se o usuário não tem tenant ativo, RBAC nem chega a resolver escopo com sucesso — a requisição falha", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 9 },
      scope: "ALL",
    });
    tenantMembershipMock.findMany.mockResolvedValue([]);
    await expect(
      requireTenantPermission("clients", "VIEW"),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("setActiveTenantCookie / clearActiveTenantCookie", () => {
  beforeEach(() => vi.clearAllMocks());

  it("grava o cookie httpOnly com o tenantId informado", async () => {
    await setActiveTenantCookie("karine");
    expect(cookieStoreMock.set).toHaveBeenCalledWith(
      "active_tenant_id",
      "karine",
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it("remove o cookie no logout/limpeza", async () => {
    await clearActiveTenantCookie();
    expect(cookieStoreMock.delete).toHaveBeenCalledWith("active_tenant_id");
  });
});

describe("isPlatformAdmin (Fase 1.2D/1.2T — allowlist mínima, nunca bypass de role)", () => {
  const ORIGINAL_ENV = process.env.PLATFORM_ADMIN_USER_IDS;
  afterEach(() => {
    process.env.PLATFORM_ADMIN_USER_IDS = ORIGINAL_ENV;
  });

  it("sem env var configurada, ninguém é platform admin", () => {
    delete process.env.PLATFORM_ADMIN_USER_IDS;
    expect(isPlatformAdmin(1)).toBe(false);
  });

  it("usuário fora da allowlist não é platform admin", () => {
    process.env.PLATFORM_ADMIN_USER_IDS = "5,10";
    expect(isPlatformAdmin(1)).toBe(false);
  });

  it("usuário na allowlist é platform admin", () => {
    process.env.PLATFORM_ADMIN_USER_IDS = "5,10";
    expect(isPlatformAdmin(10)).toBe(true);
  });
});

describe("chamada por chave de API — tenant fixo da chave (pinnedTenantId)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("usa o tenant da chave sem olhar cookie, mesmo com >1 membership", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    cookieStoreMock.get.mockReturnValue({ value: "karine" });
    const tenant = await resolveTenantContext(1, {
      pinnedTenantId: "tenant-b",
    });
    expect(tenant.tenantId).toBe("tenant-b");
    expect(cookieStoreMock.get).not.toHaveBeenCalled();
  });

  it("sem membership ativa no tenant da chave → 403, nunca cai em outro tenant", async () => {
    tenantMembershipMock.findMany.mockResolvedValue([membership("karine")]);
    await expect(
      resolveTenantContext(1, { pinnedTenantId: "tenant-b" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("requireTenantPermission repassa o tenant da chave do usuário autenticado", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 50, apiKeyTenantId: "tenant-b" },
      scope: "ALL",
    });
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    const result = await requireTenantPermission("finance", "VIEW");
    expect(result.tenant.tenantId).toBe("tenant-b");
  });

  it("requireTenant idem", async () => {
    authMock.requireAuth.mockResolvedValue({
      id: 50,
      apiKeyTenantId: "karine",
    });
    tenantMembershipMock.findMany.mockResolvedValue([
      membership("karine"),
      membership("tenant-b"),
    ]);
    const { tenant } = await requireTenant();
    expect(tenant.tenantId).toBe("karine");
  });
});
