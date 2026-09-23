import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `atendimentos` (GET/POST avulso) usava
 * `requireAuth()`. Prova que agora exige `attendances:VIEW`/
 * `attendances:CREATE` de verdade. O DELETE (`[id]/route.ts`) continua em
 * `requireAdmin` de propósito (mesmo padrão do BUG-015/BUG-010: papel legado
 * ADMIN é mecanismo de recuperação, não parte deste bug).
 *
 * Fase 1.2: a rota chama `requireTenantPermission` (não mais
 * `requirePermission` direto).
 */

function makeAuthError(message: string, status = 401): Error {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listAttendances: vi.fn(),
  createAttendance: vi.fn(),
}));
vi.mock("@/lib/atendimentos/repository", () => repoMock);

const { GET, POST } = await import("./route");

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

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/atendimentos");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/atendimentos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/atendimentos — RBAC (BUG-003)", () => {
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
      "attendances",
      "VIEW",
    );
    expect(repoMock.listAttendances).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem attendances:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError("Acesso negado: sem permissão para attendances:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listAttendances).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede attendances:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listAttendances.mockResolvedValue({ attendances: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listAttendances).toHaveBeenCalledTimes(1);
  });

  it("lista sempre filtrada pelo tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.listAttendances.mockResolvedValue({ attendances: [], total: 0 });
    await GET(makeGetRequest());
    expect(repoMock.listAttendances).toHaveBeenCalledWith(
      expect.any(Object),
      "t1",
      undefined,
    );
  });

  it("POST 403 quando falta attendances:CREATE — não chega a criar", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      makeAuthError(
        "Acesso negado: sem permissão para attendances:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ area: "trabalhista" }));
    expect(res.status).toBe(403);
    expect(repoMock.createAttendance).not.toHaveBeenCalled();
  });

  it("POST cria com o tenantId resolvido no servidor", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.createAttendance.mockResolvedValue({ id: 1 });
    await POST(makePostRequest({ clientId: 1, area: "trabalhista" }));
    expect(repoMock.createAttendance).toHaveBeenCalledWith(
      expect.any(Object),
      "t1",
      1,
    );
  });
});
