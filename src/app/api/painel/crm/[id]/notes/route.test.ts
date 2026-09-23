import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — anotar um lead fora do escopo do usuário agora
 * é bloqueado (antes só checava `crm:EDIT`, sem olhar o dono do lead).
 *
 * Fase 1.2: a rota chama `requireTenantPermission` e busca o lead com
 * `findFirst({ id, tenantId })`.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const prismaMock = vi.hoisted(() => ({
  lead: { findFirst: vi.fn() },
  leadNote: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };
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

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/crm/[id]/notes — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lead não existe", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.lead.findFirst.mockResolvedValue(null);
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(404);
  });

  it("busca o lead filtrado por tenantId (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    prismaMock.lead.findFirst.mockResolvedValue({ assignedToId: 1 });
    prismaMock.leadNote.create.mockResolvedValue({
      id: 1,
      body: "nota",
      author: { name: "Fulano" },
      createdAt: new Date(),
    });
    await POST(makeRequest({ body: "nota" }), params);
    const where = prismaMock.lead.findFirst.mock.calls[0][0].where;
    expect(where).toEqual({ id: 5, tenantId: "t1" });
  });

  it("escopo ASSIGNED: 403 quando o lead é de outro usuário — nunca cria a nota", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    prismaMock.lead.findFirst.mockResolvedValue({ assignedToId: 7 });
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.leadNote.create).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: cria a nota quando o lead é do próprio usuário", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(7, "ASSIGNED"));
    prismaMock.lead.findFirst.mockResolvedValue({ assignedToId: 7 });
    prismaMock.leadNote.create.mockResolvedValue({
      id: 1,
      body: "nota",
      author: { name: "Fulano" },
      createdAt: new Date(),
    });
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(200);
    expect(prismaMock.leadNote.create).toHaveBeenCalledTimes(1);
  });
});
