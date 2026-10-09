import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthError } from "@/lib/auth";

/**
 * Rodada RBAC AÇÃO+ESCOPO — GET/PATCH/DELETE de um acordo agora checam
 * `isOwnerInScope` contra `Agreement.responsibleId` (área financeira: não
 * altera nenhuma regra de cálculo/pagamento, só quem pode ver/mexer em qual
 * acordo). Fase 1.2: a rota chama `requireTenantPermission`.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  getAgreement: vi.fn(),
  updateAgreement: vi.fn(),
  deleteAgreement: vi.fn(),
}));
vi.mock("@/lib/acordos/repository", () => repoMock);

const { GET, PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "3" }) };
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

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ALL: 200 independente do responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 999 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("busca sempre filtrada por tenantId (anti-IDOR)", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    await GET(new NextRequest("http://localhost/x"), params);
    expect(repoMock.getAgreement).toHaveBeenCalledWith(3, "t1");
  });
});

describe("PATCH /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável — nunca atualiza", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(makePatchRequest({ notes: "x" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.updateAgreement).not.toHaveBeenCalled();
  });

  it("item 10: campo desconhecido é 400 — nunca 200 sem alterar nada", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    const res = await PATCH(
      makePatchRequest({ includeSuccumbency: true }),
      params,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: "Campo não reconhecido: includeSuccumbency.",
    });
    expect(repoMock.updateAgreement).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/painel/acordos/[id] — item 13: parceiros", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem processes:EDIT: 403 e nunca atualiza", async () => {
    tenantMock.requireTenantPermission.mockImplementation(
      async (resource: string) => {
        if (resource === "processes") throw new AuthError("Sem permissão", 403);
        return ctx(1, "ALL");
      },
    );
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    const res = await PATCH(
      makePatchRequest({ partners: [{ lawyerId: 7 }] }),
      params,
    );
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
    expect(repoMock.updateAgreement).not.toHaveBeenCalled();
  });

  it("com agreements:EDIT e processes:EDIT: repassa parceiro, percentual e sucumbência", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    repoMock.updateAgreement.mockResolvedValue({ id: 3 });
    const res = await PATCH(
      makePatchRequest({
        partners: [{ lawyerId: 7, percentage: 40, includeSuccumbency: true }],
      }),
      params,
    );
    expect(res.status).toBe(200);
    expect(repoMock.updateAgreement).toHaveBeenCalledWith(
      3,
      "t1",
      {
        partners: [{ lawyerId: 7, percentage: 40, includeSuccumbency: true }],
      },
      1,
    );
  });

  it("sem partners não exige processes:EDIT", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    repoMock.updateAgreement.mockResolvedValue({ id: 3 });
    await PATCH(makePatchRequest({ notes: "x" }), params);
    expect(tenantMock.requireTenantPermission).not.toHaveBeenCalledWith(
      "processes",
      "EDIT",
    );
  });

  it("campo desconhecido dentro do parceiro é 400", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    const res = await PATCH(
      makePatchRequest({ partners: [{ lawyerId: 7, fixedAmount: 10 }] }),
      params,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: "Campo não reconhecido: partners.0.fixedAmount.",
    });
  });

  it("item 21: parceiro sem lawyerId → 400 lista o campo obrigatório", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    const res = await PATCH(
      makePatchRequest({ partners: [{ percentage: 40 }] }),
      params,
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: "Campo obrigatório: partners.0.lawyerId.",
      missingFields: ["partners.0.lawyerId"],
      fields: [expect.objectContaining({ field: "partners.0.lawyerId" })],
    });
    expect(repoMock.updateAgreement).not.toHaveBeenCalled();
  });

  it("item 21: participationType percentual chega ao repositório", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 1 });
    repoMock.updateAgreement.mockResolvedValue({ id: 3 });
    const res = await PATCH(
      makePatchRequest({
        partners: [{ lawyerId: 7, participationType: "percentual_ambos" }],
      }),
      params,
    );
    expect(res.status).toBe(200);
    expect(repoMock.updateAgreement).toHaveBeenCalledWith(
      3,
      "t1",
      { partners: [{ lawyerId: 7, participationType: "percentual_ambos" }] },
      1,
    );
  });
});

describe("item 22 — por que o agente recebe 403 (escopo da matriz)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Departamento, agente sem departamento: só passa acordo dele mesmo; sem responsável nunca passa", async () => {
    // Agente de IA sem departamento: os "colegas" são só ele mesmo.
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(77, "DEPARTMENT", [77]),
    );
    for (const responsibleId of [null, 1, 55]) {
      repoMock.getAgreement.mockResolvedValue({ responsibleId });
      const res = await GET(new NextRequest("http://localhost/x"), params);
      expect(res.status).toBe(403);
    }
  });

  it("Acordos › Ver com escopo Todos (marcado na matriz): 200 com ou sem responsável", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(77, "ALL"));
    for (const responsibleId of [null, 1, 55]) {
      repoMock.getAgreement.mockResolvedValue({ responsibleId });
      const res = await GET(new NextRequest("http://localhost/x"), params);
      expect(res.status).toBe(200);
    }
  });
});

describe("DELETE /api/painel/acordos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o acordo é de outro responsável — nunca exclui", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ASSIGNED"));
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
    expect(repoMock.deleteAgreement).not.toHaveBeenCalled();
  });

  it("escopo DEPARTMENT: exclui quando o responsável está no mesmo departamento", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(
      ctx(1, "DEPARTMENT", [1, 55]),
    );
    repoMock.getAgreement.mockResolvedValue({ responsibleId: 55 });
    repoMock.deleteAgreement.mockResolvedValue(undefined);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(repoMock.deleteAgreement).toHaveBeenCalledTimes(1);
    expect(repoMock.deleteAgreement).toHaveBeenCalledWith(3, "t1", 1);
  });
});
