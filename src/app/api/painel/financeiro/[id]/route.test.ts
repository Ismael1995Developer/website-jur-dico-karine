import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Item 10 — PATCH estrito: campo desconhecido é 400 (antes um PATCH com
 * `status` respondia 200 sem mudar nada). */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getEntry: vi.fn(),
  updateEntry: vi.fn(),
  deleteEntry: vi.fn(),
  deleteTitle: vi.fn(),
}));
vi.mock("@/lib/financeiro/finance-repository", () => repoMock);

const { PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "278" }) };

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/painel/financeiro/[id] — entrada estrita", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
  });

  it("`status` não é campo do PATCH: 400, nada é alterado", async () => {
    const res = await PATCH(makePatchRequest({ status: "pago" }), params);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: "Campo não reconhecido: status.",
    });
    expect(repoMock.updateEntry).not.toHaveBeenCalled();
  });

  it("baixa parcial válida chega ao repositório", async () => {
    repoMock.updateEntry.mockResolvedValue({ id: 278 });
    const res = await PATCH(
      makePatchRequest({ paid: true, paidAt: "2026-10-01", paidAmount: 500 }),
      params,
    );
    expect(res.status).toBe(200);
    expect(repoMock.updateEntry).toHaveBeenCalledWith(
      278,
      "t1",
      expect.objectContaining({ paid: true, paidAmount: 500 }),
      9,
    );
  });

  it("item 15: campos de repasse no PATCH → 400 apontando a rota de repasse", async () => {
    const res = await PATCH(
      makePatchRequest({ partnerPayoutInstallmentId: 55, partnerLawyerId: 3 }),
      params,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain(
      "Campos não reconhecidos: partnerPayoutInstallmentId, partnerLawyerId.",
    );
    expect(body.error).toContain(
      "POST /api/painel/acordos/{id}/parcelas/{parcelaId}/repasses",
    );
    // A dica aparece uma vez só, mesmo com dois campos de repasse.
    expect(body.error.match(/Repasse a parceiro/g)).toHaveLength(1);
    expect(repoMock.updateEntry).not.toHaveBeenCalled();
  });

  it("item 20: competência MM-AAAA chega ao repositório como AAAA-MM-01", async () => {
    repoMock.updateEntry.mockResolvedValue({ id: 228 });
    const res = await PATCH(makePatchRequest({ competenceMonth: "09-2026" }), {
      params: Promise.resolve({ id: "228" }),
    });
    expect(res.status).toBe(200);
    expect(repoMock.updateEntry).toHaveBeenCalledWith(
      228,
      "t1",
      { competenceMonth: "2026-09-01" },
      9,
    );
  });

  it("corpo que não é JSON: 400", async () => {
    const res = await PATCH(
      new NextRequest("http://localhost/x", { method: "PATCH", body: "{" }),
      params,
    );
    expect(res.status).toBe(400);
  });
});
