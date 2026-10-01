import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * F4A — GET /api/painel/financeiro/visao-geral: somente leitura, exige
 * finance:VIEW, tenant resolvido no servidor, período validado (400). O read
 * model em si é testado contra PostgreSQL em
 * src/lib/financeiro/overview-repository.integration.test.ts.
 */

class FakeAuthError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);
vi.mock("@/lib/prisma", () => ({ prisma: { tag: "prisma-global" } }));
const repoMock = vi.hoisted(() => ({ getFinanceOverview: vi.fn() }));
vi.mock("@/lib/financeiro/overview-repository", () => repoMock);

const { GET } = await import("./route");

const ctx = {
  user: { id: 7 },
  scope: "ALL",
  tenant: {
    tenantId: "t1",
    tenantSlug: "t1",
    tenantName: "Tenant 1",
    membershipId: "m1",
    membershipRole: "owner",
  },
  scopeCtx: { userId: 7, departmentPeerIds: [] },
};

const request = (query = "") =>
  new NextRequest(`http://localhost/api/painel/financeiro/visao-geral${query}`);

const permissionOf = () =>
  tenantMock.requireTenantPermission.mock.calls.map(
    ([resource, action]) => `${resource}:${action}`,
  );

describe("GET /api/painel/financeiro/visao-geral", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("finance:VIEW permite; usa o tenant do servidor (ignora tenantId da query)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx);
    repoMock.getFinanceOverview.mockResolvedValue({ realized: { revenue: 0 } });
    const res = await GET(
      request("?from=2026-10-01&to=2026-10-31&tenantId=OUTRO"),
    );
    expect(res.status).toBe(200);
    expect(permissionOf()).toEqual(["finance:VIEW"]);
    expect(repoMock.getFinanceOverview).toHaveBeenCalledWith(
      { tag: "prisma-global" },
      { tenantId: "t1", from: "2026-10-01", to: "2026-10-31" },
    );
    expect(await res.json()).toEqual({
      overview: { realized: { revenue: 0 } },
    });
  });

  it("sem finance:VIEW → 403, nada é lido", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para finance:view", 403),
    );
    const res = await GET(request("?from=2026-10-01&to=2026-10-31"));
    expect(res.status).toBe(403);
    expect(repoMock.getFinanceOverview).not.toHaveBeenCalled();
  });

  it("sem sessão → 401", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(request("?from=2026-10-01&to=2026-10-31"));
    expect(res.status).toBe(401);
    expect(repoMock.getFinanceOverview).not.toHaveBeenCalled();
  });

  it.each([
    ["", "sem período"],
    ["?from=2026-10-01", "sem fim"],
    ["?from=01/10/2026&to=31/10/2026", "DD/MM/AAAA"],
    ["?from=2026-02-30&to=2026-03-31", "data inexistente"],
    ["?from=2026-10-31&to=2026-10-01", "início depois do fim"],
    ["?from=2001-01-01&to=2026-12-31", "longo demais"],
  ])("parâmetros inválidos (%s, %s) → 400 sem consultar", async (query) => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx);
    const res = await GET(request(query));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Período inválido.");
    expect(repoMock.getFinanceOverview).not.toHaveBeenCalled();
  });

  it("erro interno: 500 genérico, sem detalhes do Prisma nem stack", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx);
    const prismaError = new Error(
      "Invalid `prisma.financialEntry.findMany()` invocation: connect ECONNREFUSED 127.0.0.1:5433",
    );
    repoMock.getFinanceOverview.mockRejectedValue(prismaError);
    const res = await GET(request("?from=2026-10-01&to=2026-10-31"));
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "Erro interno do servidor" });
    expect(text).not.toMatch(/prisma|findMany|ECONNREFUSED|5433|at /i);
  });
});
