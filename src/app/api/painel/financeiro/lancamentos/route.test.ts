import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rotas de leitura do GPT do ChatGPT: Financeiro › Ver, filtros validados,
 * resposta enxuta. O escopo do Financeiro não recorta lançamentos (não há
 * responsável): a consulta é sempre só por tenant. */

function authError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listEntryPage: vi.fn(),
  computeSummary: vi.fn(),
}));
vi.mock("@/lib/financeiro/finance-repository", () => repoMock);

const { GET: listGET } = await import("./route");
const { GET: summaryGET } = await import("../resumo/route");

const TENANT = { tenantId: "t1" };

function allow(scope = "ALL") {
  tenantMock.requireTenantPermission.mockResolvedValue({
    user: { id: 50, kind: "AI" },
    scope,
    tenant: TENANT,
    scopeCtx: { userId: 50, departmentPeerIds: [] },
  });
}

const get = (path: string) =>
  new NextRequest(`https://karinepaulinoadvocacia.com.br/api/painel${path}`);

const DTO = {
  id: 1,
  type: "despesa",
  description: "Aluguel",
  category: "aluguel",
  amount: 3000,
  paidAmount: null,
  remainingAmount: 3000,
  dueDate: "2026-10-05T15:00:00.000Z",
  paidAt: null,
  canceledAt: null,
  status: "vencido",
  clientName: null,
  processNumber: null,
  notes: "observação interna",
  installmentNumber: 1,
  installmentTotal: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  allow();
  repoMock.listEntryPage.mockResolvedValue({
    total: 1,
    page: 1,
    pageSize: 100,
    nextCursor: null,
    entries: [DTO],
  });
  repoMock.computeSummary.mockResolvedValue({ saldo: 0, periodo: {} });
});

describe("GET /financeiro/lancamentos", () => {
  it("exige finance:VIEW e devolve a lista enxuta", async () => {
    const res = await listGET(
      get("/financeiro/lancamentos?from=2026-10-01&to=2026-10-31&pageSize=100"),
    );

    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "VIEW",
    );
    const body = await res.json();
    expect(body.entries[0]).toMatchObject({
      id: 1,
      dueDate: "2026-10-05",
      remainingAmount: 3000,
    });
    expect(body.entries[0]).not.toHaveProperty("notes");
    expect(body).not.toHaveProperty("summary");
    expect(repoMock.listEntryPage).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "2026-10-01",
        to: "2026-10-31",
        pageSize: 100,
      }),
      "t1",
    );
  });

  it.each([
    [401, "Não autenticado"],
    [403, "Acesso negado: sem permissão para finance:view"],
    [429, "Limite de requisições desta chave atingido."],
  ])("propaga %i do guard sem consultar dados", async (status, message) => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      authError(message, status),
    );
    const res = await listGET(get("/financeiro/lancamentos"));
    expect(res.status).toBe(status);
    expect(repoMock.listEntryPage).not.toHaveBeenCalled();
  });

  it.each([
    ["from depois de to", "?from=2026-10-31&to=2026-10-01"],
    ["pageSize acima de 100", "?pageSize=101"],
    ["data fora do formato", "?from=01/10/2026"],
    ["parâmetro desconhecido", "?fields=all"],
    ["cursor e page juntos", "?cursor=abc&page=2"],
  ])("400: %s", async (_label, qs) => {
    const res = await listGET(get(`/financeiro/lancamentos${qs}`));
    expect(res.status).toBe(400);
    expect(repoMock.listEntryPage).not.toHaveBeenCalled();
  });

  it.each(["SELF", "DEPARTMENT", "ALL"])(
    "escopo %s não muda a consulta: sempre o tenant inteiro",
    async (scope) => {
      allow(scope);
      await listGET(get("/financeiro/lancamentos"));
      expect(repoMock.listEntryPage).toHaveBeenCalledWith(
        expect.any(Object),
        "t1",
      );
    },
  );
});

describe("GET /financeiro/resumo", () => {
  it("exige finance:VIEW e repassa período e cliente", async () => {
    const res = await summaryGET(
      get("/financeiro/resumo?from=2026-10-01&to=2026-10-31&clientId=7"),
    );
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "VIEW",
    );
    expect(repoMock.computeSummary).toHaveBeenCalledWith(
      "t1",
      7,
      "2026-10-01",
      "2026-10-31",
    );
    expect(await res.json()).toEqual({ summary: { saldo: 0, periodo: {} } });
  });

  it("sem período: carteira inteira", async () => {
    await summaryGET(get("/financeiro/resumo"));
    expect(repoMock.computeSummary).toHaveBeenCalledWith(
      "t1",
      undefined,
      undefined,
      undefined,
    );
  });

  it.each([
    ["from depois de to", "?from=2026-11-01&to=2026-10-01"],
    ["parâmetro desconhecido", "?page=2"],
  ])("400: %s", async (_label, qs) => {
    const res = await summaryGET(get(`/financeiro/resumo${qs}`));
    expect(res.status).toBe(400);
    expect(repoMock.computeSummary).not.toHaveBeenCalled();
  });

  it("403 sem finance:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      authError("Acesso negado", 403),
    );
    const res = await summaryGET(get("/financeiro/resumo"));
    expect(res.status).toBe(403);
  });
});
