import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Auditoria do Financeiro (C8) — a ficha financeira do cliente resolve o
 * tenant e consulta só dentro dele (antes: `requirePermission` sem tenant e
 * busca só por `clientId`, lendo cliente de outro escritório pelo ID). */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const summaryMock = vi.hoisted(() => ({
  getClientFinancialSummary: vi.fn(),
}));
vi.mock("@/lib/financeiro/client-case-receipt", () => summaryMock);

const { GET } = await import("./route");

const request = new NextRequest("http://localhost/x");

describe("GET /api/painel/clientes/[id]/resultado-financeiro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "tenant-a" },
    });
    summaryMock.getClientFinancialSummary.mockResolvedValue({
      receivedFromProcesses: 0,
      receivedFromAgreements: 0,
      totalReceived: 0,
      receipts: [],
    });
  });

  it("exige finance:VIEW no tenant e repassa o tenant à consulta", async () => {
    const res = await GET(request, { params: Promise.resolve({ id: "31" }) });
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "VIEW",
    );
    expect(summaryMock.getClientFinancialSummary).toHaveBeenCalledWith(
      31,
      "tenant-a",
    );
  });
});
