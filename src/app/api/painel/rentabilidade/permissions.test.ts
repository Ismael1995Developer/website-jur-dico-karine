import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rentabilidade e Marketing & Aquisição seguem as próprias caixas da
 * matriz: exportar pede Rentabilidade › Exportar; lançar, editar e excluir
 * investimento pedem Marketing › Criar/Editar. Leituras seguem em
 * Rentabilidade › Ver. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const marketingRepo = vi.hoisted(() => ({
  createMarketingInvestment: vi.fn(),
  listMarketingInvestments: vi.fn().mockResolvedValue([]),
  updateMarketingInvestment: vi.fn(),
  deleteMarketingInvestment: vi.fn(),
}));
vi.mock("@/lib/marketing/repository", () => marketingRepo);

const rentRepo = vi.hoisted(() => ({
  getChannelPerformance: vi.fn().mockResolvedValue([]),
  getClientProfitability: vi.fn().mockResolvedValue([]),
  getProcessProfitability: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/rentabilidade/repository", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...rentRepo,
}));

const marketing = await import("./marketing/route");
const marketingId = await import("./marketing/[id]/route");
const exportClientes = await import("./exportar/clientes/route");
const exportProcessos = await import("./exportar/processos/route");
const exportMarketing = await import("./exportar/marketing/route");

const url = (path: string) =>
  `https://exemplo.test/api/painel/rentabilidade${path}`;
const params = { params: Promise.resolve({ id: "3" }) };
const denied = () => Object.assign(new Error("Acesso negado"), { status: 403 });

beforeEach(() => {
  vi.clearAllMocks();
  tenantMock.requireTenantPermission.mockRejectedValue(denied());
});

describe("permissões de Rentabilidade e Marketing", () => {
  it.each([
    [
      "POST /marketing",
      () =>
        marketing.POST(
          new NextRequest(url("/marketing"), {
            method: "POST",
            body: JSON.stringify({}),
          }),
        ),
      ["marketing", "CREATE"],
    ],
    [
      "PATCH /marketing/[id]",
      () =>
        marketingId.PATCH(
          new NextRequest(url("/marketing/3"), {
            method: "PATCH",
            body: JSON.stringify({}),
          }),
          params,
        ),
      ["marketing", "EDIT"],
    ],
    [
      "DELETE /marketing/[id]",
      () =>
        marketingId.DELETE(
          new NextRequest(url("/marketing/3"), { method: "DELETE" }),
          params,
        ),
      ["marketing", "EDIT"],
    ],
    [
      "GET /exportar/clientes",
      () => exportClientes.GET(new NextRequest(url("/exportar/clientes"))),
      ["profitability", "EXPORT"],
    ],
    [
      "GET /exportar/processos",
      () => exportProcessos.GET(new NextRequest(url("/exportar/processos"))),
      ["profitability", "EXPORT"],
    ],
    [
      "GET /exportar/marketing",
      () => exportMarketing.GET(new NextRequest(url("/exportar/marketing"))),
      ["profitability", "EXPORT"],
    ],
    [
      "GET /marketing (leitura)",
      () => marketing.GET(new NextRequest(url("/marketing"))),
      ["profitability", "VIEW"],
    ],
  ] as const)("%s pede %j; sem ela, 403", async (_name, call, grant) => {
    const res = await call();
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(...grant);
    expect(marketingRepo.createMarketingInvestment).not.toHaveBeenCalled();
    expect(marketingRepo.updateMarketingInvestment).not.toHaveBeenCalled();
    expect(marketingRepo.deleteMarketingInvestment).not.toHaveBeenCalled();
  });
});
