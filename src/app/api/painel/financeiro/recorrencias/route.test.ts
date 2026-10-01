import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * F2 — RBAC das rotas de despesas recorrentes. Reaproveitam o recurso
 * `finance` (sem recurso novo): VIEW lê; CREATE cria e sincroniza (gera
 * lançamentos); EDIT edita/pausa/reativa/encerra; DELETE exclui. Tenant
 * sempre o resolvido no servidor.
 */

class FakeAuthError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);
vi.mock("@/lib/prisma", () => ({ prisma: { tag: "prisma-global" } }));

const repoMock = vi.hoisted(() => ({
  listFinancialRecurrences: vi.fn(),
  createFinancialRecurrence: vi.fn(),
  getFinancialRecurrence: vi.fn(),
  updateFinancialRecurrence: vi.fn(),
  deleteFinancialRecurrence: vi.fn(),
  pauseFinancialRecurrence: vi.fn(),
  resumeFinancialRecurrence: vi.fn(),
  endFinancialRecurrence: vi.fn(),
  syncFinancialRecurrences: vi.fn(),
}));
vi.mock("@/lib/financeiro/recurrence/repository", () => repoMock);

const collection = await import("./route");
const item = await import("./[id]/route");
const pause = await import("./[id]/pausar/route");
const resume = await import("./[id]/reativar/route");
const end = await import("./[id]/encerrar/route");
const sync = await import("./sincronizar/route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};
const ctx = {
  user: { id: 7 },
  scope: "ALL",
  tenant: TENANT,
  scopeCtx: { userId: 7, departmentPeerIds: [] },
};

/** Usuário que só tem finance:VIEW. */
function viewOnly() {
  tenantMock.requireTenantPermission.mockImplementation(
    async (resource: string, action: string) => {
      if (resource === "finance" && action === "VIEW") return ctx;
      throw new FakeAuthError(
        `Acesso negado: sem permissão para ${resource}:${action.toLowerCase()}`,
        403,
      );
    },
  );
}

function allowAll() {
  tenantMock.requireTenantPermission.mockResolvedValue(ctx);
}

const url = (path = "") =>
  `http://localhost/api/painel/financeiro/recorrencias${path}`;
const json = (method: string, path: string, body?: unknown) =>
  new NextRequest(url(path), {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

const validBody = {
  description: "OpenAI",
  amount: 100,
  category: "softwares_sistemas",
  frequency: "MONTHLY",
  startDate: "2026-09-20",
};

const permissionOf = () =>
  tenantMock.requireTenantPermission.mock.calls.map(
    ([resource, action]) => `${resource}:${action}`,
  );

describe("/api/painel/financeiro/recorrencias — RBAC reaproveita finance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockReset();
  });

  it("GET lista exige finance:VIEW e usa o tenant do servidor", async () => {
    allowAll();
    repoMock.listFinancialRecurrences.mockResolvedValue([]);
    const res = await collection.GET(new NextRequest(url("?status=ATIVA")));
    expect(res.status).toBe(200);
    expect(permissionOf()).toEqual(["finance:VIEW"]);
    expect(repoMock.listFinancialRecurrences).toHaveBeenCalledWith(
      expect.anything(),
      "t1",
      { status: "ATIVA" },
    );
  });

  it("GET ignora status desconhecido", async () => {
    allowAll();
    repoMock.listFinancialRecurrences.mockResolvedValue([]);
    await collection.GET(new NextRequest(url("?status=HACK")));
    expect(repoMock.listFinancialRecurrences).toHaveBeenCalledWith(
      expect.anything(),
      "t1",
      { status: undefined },
    );
  });

  it("401 sem sessão — nada é lido", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await collection.GET(new NextRequest(url()));
    expect(res.status).toBe(401);
    expect(repoMock.listFinancialRecurrences).not.toHaveBeenCalled();
  });

  it("POST exige finance:CREATE; cria com tenant e ator do servidor", async () => {
    allowAll();
    repoMock.createFinancialRecurrence.mockResolvedValue({ id: 1 });
    const res = await collection.POST(json("POST", "", validBody));
    expect(res.status).toBe(201);
    expect(permissionOf()).toEqual(["finance:CREATE"]);
    expect(repoMock.createFinancialRecurrence).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ tenantId: "t1", actorId: 7 }),
    );
  });

  it("POST 400 para receita (v1 só despesa) — sem chamar o repositório", async () => {
    allowAll();
    const res = await collection.POST(
      json("POST", "", { ...validBody, type: "receita" }),
    );
    expect(res.status).toBe(400);
    expect(repoMock.createFinancialRecurrence).not.toHaveBeenCalled();
  });

  it("POST aceita dueDay em mensal/anual e repassa ao repositório", async () => {
    allowAll();
    repoMock.createFinancialRecurrence.mockResolvedValue({ id: 1 });
    for (const body of [
      { ...validBody, startDate: "2026-10-01", dueDay: 20 },
      { ...validBody, frequency: "YEARLY", dueDay: "31" },
    ]) {
      const res = await collection.POST(json("POST", "", body));
      expect(res.status).toBe(201);
    }
    const sent = repoMock.createFinancialRecurrence.mock.calls.map(
      ([, input]) => input.data.dueDay,
    );
    expect(sent).toEqual([20, 31]);
  });

  it.each([
    ["semanal + dueDay", { frequency: "WEEKLY", dueDay: 5 }],
    ["dueDay 0", { dueDay: 0 }],
    ["dueDay 32", { dueDay: 32 }],
  ])("POST 400 para %s — sem chamar o repositório", async (_label, patch) => {
    allowAll();
    const res = await collection.POST(
      json("POST", "", { ...validBody, ...patch }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.issues.map((i: { path: string[] }) => i.path[0])).toContain(
      "dueDay",
    );
    expect(repoMock.createFinancialRecurrence).not.toHaveBeenCalled();
  });

  it("GET detalhe de outro tenant (repositório devolve null) → 404", async () => {
    allowAll();
    repoMock.getFinancialRecurrence.mockResolvedValue(null);
    const res = await item.GET(new NextRequest(url("/99")), params("99"));
    expect(res.status).toBe(404);
    expect(repoMock.getFinancialRecurrence).toHaveBeenCalledWith(
      expect.anything(),
      "t1",
      99,
    );
  });

  it("id inválido → 400", async () => {
    allowAll();
    const res = await item.GET(new NextRequest(url("/abc")), params("abc"));
    expect(res.status).toBe(400);
  });

  it("PATCH exige finance:EDIT; pausar/reativar/encerrar também", async () => {
    allowAll();
    repoMock.updateFinancialRecurrence.mockResolvedValue({ id: 1 });
    repoMock.pauseFinancialRecurrence.mockResolvedValue({ id: 1 });
    repoMock.resumeFinancialRecurrence.mockResolvedValue({ id: 1 });
    repoMock.endFinancialRecurrence.mockResolvedValue({ id: 1 });
    expect(
      (await item.PATCH(json("PATCH", "/1", { amount: 120 }), params("1")))
        .status,
    ).toBe(200);
    expect(
      (await pause.POST(json("POST", "/1/pausar"), params("1"))).status,
    ).toBe(200);
    expect(
      (await resume.POST(json("POST", "/1/reativar"), params("1"))).status,
    ).toBe(200);
    expect(
      (await end.POST(json("POST", "/1/encerrar"), params("1"))).status,
    ).toBe(200);
    expect(permissionOf()).toEqual([
      "finance:EDIT",
      "finance:EDIT",
      "finance:EDIT",
      "finance:EDIT",
    ]);
    expect(repoMock.pauseFinancialRecurrence).toHaveBeenCalledWith(
      expect.anything(),
      { tenantId: "t1", id: 1, actorId: 7 },
    );
  });

  it("DELETE exige finance:DELETE e repassa o 409 do repositório", async () => {
    allowAll();
    const conflict = Object.assign(new Error("Encerre a recorrência."), {
      status: 409,
    });
    repoMock.deleteFinancialRecurrence.mockRejectedValue(conflict);
    const res = await item.DELETE(json("DELETE", "/1"), params("1"));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Encerre a recorrência." });
    expect(permissionOf()).toEqual(["finance:DELETE"]);
  });

  it("sincronizar exige finance:CREATE", async () => {
    allowAll();
    repoMock.syncFinancialRecurrences.mockResolvedValue({
      recurrences: 1,
      created: 3,
    });
    const res = await sync.POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recurrences: 1, created: 3 });
    expect(permissionOf()).toEqual(["finance:CREATE"]);
    expect(repoMock.syncFinancialRecurrences).toHaveBeenCalledWith(
      expect.anything(),
      { tenantId: "t1" },
    );
  });

  describe("usuário somente finance:VIEW", () => {
    beforeEach(() => viewOnly());

    it("lê a lista", async () => {
      repoMock.listFinancialRecurrences.mockResolvedValue([]);
      expect((await collection.GET(new NextRequest(url()))).status).toBe(200);
    });

    it("NÃO sincroniza (403) — nenhuma escrita", async () => {
      const res = await sync.POST();
      expect(res.status).toBe(403);
      expect(repoMock.syncFinancialRecurrences).not.toHaveBeenCalled();
    });

    it("não cria, não edita, não pausa/reativa/encerra, não exclui", async () => {
      const responses = await Promise.all([
        collection.POST(json("POST", "", validBody)),
        item.PATCH(json("PATCH", "/1", { amount: 1 }), params("1")),
        pause.POST(json("POST", "/1/pausar"), params("1")),
        resume.POST(json("POST", "/1/reativar"), params("1")),
        end.POST(json("POST", "/1/encerrar"), params("1")),
        item.DELETE(json("DELETE", "/1"), params("1")),
      ]);
      expect(responses.map((res) => res.status)).toEqual([
        403, 403, 403, 403, 403, 403,
      ]);
      for (const fn of [
        repoMock.createFinancialRecurrence,
        repoMock.updateFinancialRecurrence,
        repoMock.pauseFinancialRecurrence,
        repoMock.resumeFinancialRecurrence,
        repoMock.endFinancialRecurrence,
        repoMock.deleteFinancialRecurrence,
      ]) {
        expect(fn).not.toHaveBeenCalled();
      }
    });
  });
});
