import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GatewayError,
  assertTenantSession,
  getStatus,
  publicGatewayMessage,
  sendText,
} from "./gateway";

const TOKEN = "super-secret-token";
const TENANT = "c" + "a".repeat(24);
const OTHER = "c" + "b".repeat(24);

describe("publicGatewayMessage", () => {
  it("não devolve o token nem um 401 cru", () => {
    expect(publicGatewayMessage(401, TOKEN, TOKEN)).toBe(
      "WhatsApp indisponível no momento.",
    );
    expect(publicGatewayMessage(409, `falha ${TOKEN}`, TOKEN)).toBe(
      "Falha ao falar com o WhatsApp.",
    );
    expect(publicGatewayMessage(409, "QR expirou.", TOKEN)).toBe("QR expirou.");
    expect(publicGatewayMessage(404, "unknown session", TOKEN)).toBe(
      "unknown session",
    );
  });
});

describe("assertTenantSession", () => {
  it("aceita karine e um cuid, e recusa caminho e ponto", () => {
    expect(assertTenantSession("karine")).toBe("karine");
    expect(assertTenantSession("c" + "a".repeat(24))).toBe(
      "c" + "a".repeat(24),
    );
    expect(() => assertTenantSession("../x")).toThrow(GatewayError);
    expect(() => assertTenantSession("a.b")).toThrow(GatewayError);
  });
});

describe("gateway — sessão do tenant", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.WPP_GATEWAY_TOKEN;
    delete process.env.WPP_GATEWAY_URL;
  });

  it("consulta o status do escritório logado e não repassa a string do QR", async () => {
    process.env.WPP_GATEWAY_TOKEN = TOKEN;
    process.env.WPP_GATEWAY_URL = "http://gateway.test";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          state: { status: "qr_ready", qr: "pairing-secret" },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const status = await getStatus(TENANT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`http://gateway.test/sessions/${TENANT}/status`);
    expect(url).not.toContain(OTHER);
    expect((init.headers as Record<string, string>)["x-gateway-token"]).toBe(
      TOKEN,
    );
    expect(status.status).toBe("qr_ready");
    expect(status.qrDataUrl?.startsWith("data:image/png;base64,")).toBe(true);
    expect(JSON.stringify(status)).not.toContain("pairing-secret");
    expect(JSON.stringify(status)).not.toContain(TOKEN);
  });

  it("repassa o erro do gateway sem o token", async () => {
    process.env.WPP_GATEWAY_TOKEN = TOKEN;
    process.env.WPP_GATEWAY_URL = "http://gateway.test";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: `token ${TOKEN} recusado` }), {
          status: 409,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(
      sendText(TENANT, "5511999999999@s.whatsapp.net", "oi", {
        userId: "1",
        userName: "Ana",
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: "Falha ao falar com o WhatsApp.",
    });
    await expect(
      sendText(TENANT, "5511999999999@s.whatsapp.net", "oi", {
        userId: "1",
        userName: "Ana",
      }),
    ).rejects.toBeInstanceOf(GatewayError);
  });
});
