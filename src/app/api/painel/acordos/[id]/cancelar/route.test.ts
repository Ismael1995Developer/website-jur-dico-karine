import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Cancelar acordo: corpo estrito (campo desconhecido = 400) e motivo
 * obrigatório — nunca cancela "em silêncio". */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getAgreement: vi.fn(),
  cancelAgreement: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "3" }) };
const TENANT = { tenantId: "t1" };

function ctx(userId: number, scope: string) {
  return {
    user: { id: userId },
    scope,
    tenant: TENANT,
    scopeCtx: { userId, departmentPeerIds: [] },
  };
}

function post(body?: string) {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe("POST /api/painel/acordos/[id]/cancelar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    repoMock.cancelAgreement.mockResolvedValue({ id: 3 });
  });

  it("com motivo: cancela e grava o motivo", async () => {
    const res = await POST(
      post(JSON.stringify({ reason: "  Acordo refeito  " })),
      params,
    );
    expect(res.status).toBe(200);
    expect(repoMock.cancelAgreement).toHaveBeenCalledWith(
      3,
      "t1",
      "Acordo refeito",
      1,
    );
  });

  it("campo desconhecido: 400 com o nome do campo — nunca cancela", async () => {
    const res = await POST(
      post(JSON.stringify({ reason: "Acordo refeito", motivo: "x" })),
      params,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Campo não reconhecido: motivo.");
    expect(repoMock.cancelAgreement).not.toHaveBeenCalled();
  });

  it.each([
    ["sem motivo", JSON.stringify({})],
    ["motivo curto", JSON.stringify({ reason: " a " })],
    ["corpo vazio", undefined],
    ["JSON inválido", "{reason:"],
  ])("%s: 400 pedindo o motivo", async (_label, body) => {
    const res = await POST(post(body), params);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/motivo do cancelamento/);
    expect(repoMock.cancelAgreement).not.toHaveBeenCalled();
  });

  it("acordo de outro responsável fora do escopo: 403 antes de ler o corpo", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await POST(
      post(JSON.stringify({ reason: "Acordo refeito" })),
      params,
    );
    expect(res.status).toBe(403);
    expect(repoMock.cancelAgreement).not.toHaveBeenCalled();
  });
});
