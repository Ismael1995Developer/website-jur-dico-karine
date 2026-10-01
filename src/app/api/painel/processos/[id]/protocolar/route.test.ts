import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * POST /api/painel/processos/[id]/protocolar — Rodada 4B.1: o tenant
 * resolvido no servidor chega ao domínio (protocolProcess filtra e trava o
 * Process no tenant); processo de outro tenant é 404 sem tentar protocolar;
 * a recusa do domínio para processo de CASO sai como 409.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getProcessDetail: vi.fn(),
  protocolProcess: vi.fn(),
}));
vi.mock("@/lib/processos/process-repository", () => repoMock);

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };
const CNJ = "0001234-56.2026.5.04.0001";

function ctx(userId: number, scope: string) {
  return {
    user: { id: userId },
    scope,
    tenant: { tenantId: "t1" },
    scopeCtx: { userId, departmentPeerIds: [] },
  };
}

const request = (body: unknown) =>
  new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => vi.clearAllMocks());

describe("POST /api/painel/processos/[id]/protocolar", () => {
  it("passa o tenantId resolvido no servidor para o domínio", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    repoMock.protocolProcess.mockResolvedValue({ id: 5 });

    const res = await POST(request({ processNumber: CNJ }), params);
    expect(res.status).toBe(200);
    expect(repoMock.getProcessDetail).toHaveBeenCalledWith(5, "t1");
    expect(repoMock.protocolProcess).toHaveBeenCalledWith(5, CNJ, 1, "t1");
  });

  it("404 quando o processo não existe neste tenant — nunca tenta protocolar", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue(null);
    const res = await POST(request({ processNumber: CNJ }), params);
    expect(res.status).toBe(404);
    expect(repoMock.protocolProcess).not.toHaveBeenCalled();
  });

  it("processo de CASO: a recusa do domínio (409) chega ao cliente com a orientação", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getProcessDetail.mockResolvedValue({
      id: 5,
      responsibleLawyerId: 1,
    });
    repoMock.protocolProcess.mockRejectedValue(
      Object.assign(
        new Error("Este processo pertence ao caso #9: protocole pelo caso."),
        { status: 409 },
      ),
    );
    const res = await POST(request({ processNumber: CNJ }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/caso #9/);
  });
});
