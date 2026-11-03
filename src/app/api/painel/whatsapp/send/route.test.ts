import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const TENANT = "c" + "a".repeat(24);
const OTHER = "c" + "b".repeat(24);

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requireChatSend: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/whatsapp/access", () => authMock);

const gatewayMock = vi.hoisted(() => ({ sendText: vi.fn() }));
vi.mock("@/lib/whatsapp/gateway", () => gatewayMock);

const { POST } = await import("./route");

function request(body: unknown) {
  return new NextRequest("http://localhost/api/painel/whatsapp/send", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/whatsapp/send", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("403 sem chat:CREATE e não chama o gateway", async () => {
    authMock.requireChatSend.mockRejectedValue(
      new authMock.AuthError(
        "Acesso negado: sem permissão para chat:create",
        403,
      ),
    );
    const res = await POST(
      request({ jid: "5511999999999@s.whatsapp.net", text: "oi" }),
    );
    expect(res.status).toBe(403);
    expect(gatewayMock.sendText).not.toHaveBeenCalled();
  });

  it("envia na sessão do tenant logado e ignora outro tenant no corpo", async () => {
    authMock.requireChatSend.mockResolvedValue({
      user: { id: 7, name: "Ana" },
      tenantId: TENANT,
    });
    gatewayMock.sendText.mockResolvedValue({ id: "m1", text: "oi" });
    const res = await POST(
      request({
        jid: "5511999999999@s.whatsapp.net",
        text: "oi",
        tenantId: OTHER,
      }),
    );
    expect(res.status).toBe(400);
    expect(gatewayMock.sendText).not.toHaveBeenCalled();
  });

  it("chama o gateway só com o tenant resolvido no servidor", async () => {
    authMock.requireChatSend.mockResolvedValue({
      user: { id: 7, name: "Ana" },
      tenantId: TENANT,
    });
    gatewayMock.sendText.mockResolvedValue({ id: "m1", text: "oi" });
    const res = await POST(
      request({ jid: "5511999999999@s.whatsapp.net", text: "oi" }),
    );
    expect(res.status).toBe(200);
    expect(gatewayMock.sendText).toHaveBeenCalledWith(
      TENANT,
      "5511999999999@s.whatsapp.net",
      "oi",
      { userId: "7", userName: "Ana" },
    );
    expect(gatewayMock.sendText.mock.calls[0]?.[0]).not.toBe(OTHER);
  });
});
