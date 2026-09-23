import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `crm` usava `requireAuth()` (qualquer conta
 * autenticada, sem checar o RBAC granular). Prova que agora exige
 * `crm:VIEW` de verdade. Rodada RBAC AÇÃO+ESCOPO: prova também que o escopo
 * (`Lead.assignedToId`) filtra a listagem na própria query.
 *
 * Fase 1.2: a rota chama `requireTenantPermission` (não mais
 * `requirePermission` direto) — mockado aqui já com `tenant`/`scopeCtx`
 * prontos, o mesmo formato que a implementação real devolve.
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const prismaMock = vi.hoisted(() => ({
  lead: {
    count: vi.fn(),
    findMany: vi.fn(),
    groupBy: vi.fn(),
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { GET } = await import("./route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/crm");
}

describe("GET /api/painel/crm — RBAC (BUG-003)", () => {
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
      "crm",
      "VIEW",
    );
    expect(prismaMock.lead.findMany).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem crm:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para crm:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(prismaMock.lead.findMany).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede crm:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
      tenant: TENANT,
      scopeCtx: { userId: 1, departmentPeerIds: [] },
    });
    prismaMock.lead.count.mockResolvedValue(0);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.lead.groupBy.mockResolvedValue([]);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(prismaMock.lead.findMany).toHaveBeenCalledTimes(1);
  });

  it("toda query é filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
      tenant: TENANT,
      scopeCtx: { userId: 1, departmentPeerIds: [] },
    });
    prismaMock.lead.count.mockResolvedValue(0);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.lead.groupBy.mockResolvedValue([]);
    await GET(makeGetRequest());
    const where = prismaMock.lead.findMany.mock.calls[0][0].where;
    expect(where.tenantId).toBe("t1");
  });

  it("escopo ALL: não aplica filtro de assignedToId na query", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
      tenant: TENANT,
      scopeCtx: { userId: 1, departmentPeerIds: [] },
    });
    prismaMock.lead.count.mockResolvedValue(0);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.lead.groupBy.mockResolvedValue([]);
    await GET(makeGetRequest());
    const where = prismaMock.lead.findMany.mock.calls[0][0].where;
    expect(where.assignedToId).toBeUndefined();
  });

  it("escopo ASSIGNED: filtra a query por assignedToId = usuário logado", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 7 },
      scope: "ASSIGNED",
      tenant: TENANT,
      scopeCtx: { userId: 7, departmentPeerIds: [] },
    });
    prismaMock.lead.count.mockResolvedValue(0);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.lead.groupBy.mockResolvedValue([]);
    await GET(makeGetRequest());
    const where = prismaMock.lead.findMany.mock.calls[0][0].where;
    expect(where.assignedToId).toBe(7);
  });

  it("escopo DEPARTMENT: filtra por assignedToId IN os pares do departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 7 },
      scope: "DEPARTMENT",
      tenant: TENANT,
      scopeCtx: { userId: 7, departmentPeerIds: [7, 8, 9] },
    });
    prismaMock.lead.count.mockResolvedValue(0);
    prismaMock.lead.findMany.mockResolvedValue([]);
    prismaMock.lead.groupBy.mockResolvedValue([]);
    await GET(makeGetRequest());
    const where = prismaMock.lead.findMany.mock.calls[0][0].where;
    expect(where.assignedToId).toEqual({ in: [7, 8, 9] });
    const groupByWhere = prismaMock.lead.groupBy.mock.calls[0][0].where;
    expect(groupByWhere.assignedToId).toEqual({ in: [7, 8, 9] });
  });
});
