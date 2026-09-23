import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de um lead individual agora checam
 * `isOwnerInScope` contra `Lead.assignedToId` antes de devolver/alterar o
 * registro (antes só checava `crm:VIEW`/`crm:EDIT`, sem olhar o dono).
 *
 * Fase 1.2: a rota chama `requireTenantPermission` — mockado já com
 * `tenant`/`scopeCtx` prontos — e busca o lead com `findFirst({ id,
 * tenantId })`, nunca `findUnique({ id })` sozinho (anti-IDOR cross-tenant).
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const prismaMock = vi.hoisted(() => ({
  lead: { findFirst: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };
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

function makeLead(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    assignedToId: 7,
    consentAt: null,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    events: [],
    notes: [],
    assignedTo: null,
    ...overrides,
  };
}

describe("GET /api/painel/crm/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lead não existe", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.lead.findFirst.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(404);
  });

  it("busca o lead filtrado por tenantId (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.lead.findFirst.mockResolvedValue(makeLead());
    await GET(new NextRequest("http://localhost/x"), params);
    const where = prismaMock.lead.findFirst.mock.calls[0][0].where;
    expect(where).toEqual({ id: 5, tenantId: "t1" });
  });

  it("escopo ASSIGNED: 403 quando o lead é atribuído a OUTRO usuário", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.lead.findFirst.mockResolvedValue(makeLead({ assignedToId: 7 }));
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 200 quando o lead é atribuído ao PRÓPRIO usuário", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    prismaMock.lead.findFirst.mockResolvedValue(makeLead({ assignedToId: 7 }));
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("escopo ALL: 200 independente de quem é o assignedToId", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.lead.findFirst.mockResolvedValue(
      makeLead({ assignedToId: 999 }),
    );
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/painel/crm/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  function makePatchRequest(body: unknown) {
    return new NextRequest("http://localhost/x", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("escopo ASSIGNED: 403 quando o lead é de outro usuário — nunca chama update", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.lead.findFirst.mockResolvedValue({ assignedToId: 7 });
    const res = await PATCH(makePatchRequest({ status: "GANHO" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.lead.update).not.toHaveBeenCalled();
  });

  it("escopo DEPARTMENT: passa quando o dono do lead está no mesmo departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(1, "DEPARTMENT", [1, 7]),
    );
    prismaMock.lead.findFirst.mockResolvedValue({ assignedToId: 7 });
    prismaMock.lead.update.mockResolvedValue({ status: "GANHO" });
    const res = await PATCH(makePatchRequest({ status: "GANHO" }), params);
    expect(res.status).toBe(200);
    expect(prismaMock.lead.update).toHaveBeenCalledTimes(1);
  });
});
