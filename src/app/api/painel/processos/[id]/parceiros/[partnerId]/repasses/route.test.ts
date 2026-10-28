import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Auditoria do Financeiro (C10) — o repasse é uma conta a pagar: além de
 * editar o processo, exige a permissão de criar lançamento financeiro. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({ createPartnerPayout: vi.fn() }));
vi.mock("@/lib/parceiros/repository", () => repoMock);

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "12", partnerId: "4" }) };

function makeRequest() {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ amount: 500, dueDate: "2026-10-30" }),
  });
}

class Forbidden extends Error {
  status = 403;
}

describe("POST .../parceiros/[partnerId]/repasses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
    repoMock.createPartnerPayout.mockResolvedValue({ id: 77 });
  });

  it("exige processes:EDIT e finance:CREATE", async () => {
    const res = await POST(makeRequest(), params);
    expect(res.status).toBe(201);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "CREATE",
    );
  });

  it("sem permissão financeira: 403 e nenhum lançamento criado", async () => {
    tenantMock.requireTenantPermission.mockImplementation(
      async (resource: string) => {
        if (resource === "finance") throw new Forbidden("Acesso negado");
        return { user: { id: 9 }, tenant: { tenantId: "t1" } };
      },
    );
    const res = await POST(makeRequest(), params);
    expect(res.status).toBe(403);
    expect(repoMock.createPartnerPayout).not.toHaveBeenCalled();
  });
});
