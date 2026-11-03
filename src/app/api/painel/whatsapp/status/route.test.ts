import { beforeEach, describe, expect, it, vi } from "vitest";

const TENANT = "c" + "a".repeat(24);

const authMock = vi.hoisted(() => ({ requireChatView: vi.fn() }));
vi.mock("@/lib/whatsapp/access", () => authMock);

const gatewayMock = vi.hoisted(() => ({ getStatus: vi.fn() }));
vi.mock("@/lib/whatsapp/gateway", () => gatewayMock);

const { GET } = await import("./route");

describe("GET /api/painel/whatsapp/status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lê a sessão do tenant do login, sem id na URL", async () => {
    authMock.requireChatView.mockResolvedValue({
      user: { id: 1, name: "Ana" },
      tenantId: TENANT,
    });
    gatewayMock.getStatus.mockResolvedValue({
      status: "connected",
      phone: "5551",
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(gatewayMock.getStatus).toHaveBeenCalledWith(TENANT);
    await expect(res.json()).resolves.toEqual({
      status: "connected",
      phone: "5551",
    });
  });
});
