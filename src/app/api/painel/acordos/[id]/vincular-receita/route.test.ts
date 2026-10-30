import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getAgreement: vi.fn(),
  linkExistingRevenue: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };

function ctx(scope: string) {
  return {
    user: { id: 7 },
    scope,
    tenant: { tenantId: "t1" },
    scopeCtx: { userId: 7, departmentPeerIds: [] },
  };
}

const post = () =>
  new NextRequest("http://localhost/api/painel/acordos/5/vincular-receita", {
    method: "POST",
    body: JSON.stringify({ financialEntryId: 90 }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  tenantMock.requireTenantPermission.mockResolvedValue(ctx("ASSIGNED"));
  repoMock.getAgreement.mockResolvedValue({ responsibleId: 7 });
  repoMock.linkExistingRevenue.mockResolvedValue({ id: 30 });
});

describe("POST /acordos/[id]/vincular-receita", () => {
  it("escopo ASSIGNED de outro responsável: 403 e não vincula", async () => {
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await POST(post(), params);
    expect(res.status).toBe(403);
    expect(repoMock.linkExistingRevenue).not.toHaveBeenCalled();
  });

  it("responsável no escopo: vincula a receita já existente", async () => {
    const res = await POST(post(), params);
    expect(res.status).toBe(201);
    expect(repoMock.linkExistingRevenue).toHaveBeenCalledWith(
      5,
      "t1",
      { financialEntryId: 90 },
      7,
    );
  });
});
