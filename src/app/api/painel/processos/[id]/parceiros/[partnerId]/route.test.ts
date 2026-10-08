import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Item 2 — percentual e sucumbência do parceiro editáveis depois de
 * criado, pela API (caso Harrisson); item 10 — campo desconhecido é 400. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  updatePartnerLawyer: vi.fn(),
  deletePartnerLawyer: vi.fn(),
}));
vi.mock("@/lib/parceiros/repository", () => repoMock);

const { PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "12", partnerId: "4" }) };

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/painel/processos/[id]/parceiros/[partnerId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
  });

  it("liga a sucumbência de um vínculo existente", async () => {
    repoMock.updatePartnerLawyer.mockResolvedValue({ id: 4 });
    const res = await PATCH(
      makePatchRequest({ includeSuccumbency: true, percentage: 50 }),
      params,
    );
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
    expect(repoMock.updatePartnerLawyer).toHaveBeenCalledWith(
      12,
      4,
      "t1",
      { includeSuccumbency: true, percentage: 50 },
      9,
    );
  });

  it("campo desconhecido: 400, nada é alterado", async () => {
    const res = await PATCH(makePatchRequest({ sucumbencia: true }), params);
    expect(res.status).toBe(400);
    expect(repoMock.updatePartnerLawyer).not.toHaveBeenCalled();
  });
});
