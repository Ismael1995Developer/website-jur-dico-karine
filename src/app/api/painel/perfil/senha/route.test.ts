import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** BUG-009 — a rota em si: exige sessão, valida o corpo, delega a troca ao
 * repositório e reemite o cookie de sessão (senão a revogação de sessões
 * antigas, feita pelo repositório, derrubaria o próprio usuário). */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireSessionAuth: vi.fn(),
    setSessionCookie: vi.fn().mockResolvedValue(undefined),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const repoMock = vi.hoisted(() => ({ changeOwnPassword: vi.fn() }));
vi.mock("@/lib/users/repository", () => repoMock);

const { POST } = await import("./route");

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/perfil/senha", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/perfil/senha", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 quando não autenticado", async () => {
    authMock.requireSessionAuth.mockRejectedValue(
      new authMock.AuthError("Não autenticado", 401),
    );
    const res = await POST(
      makeRequest({ currentPassword: "a", newPassword: "12345678" }),
    );
    expect(res.status).toBe(401);
    expect(repoMock.changeOwnPassword).not.toHaveBeenCalled();
  });

  it("400 quando a nova senha é curta demais — nem chama o repositório", async () => {
    authMock.requireSessionAuth.mockResolvedValue({
      id: 1,
      email: "a@b.com",
      role: "AUTHOR",
    });
    const res = await POST(
      makeRequest({ currentPassword: "atual", newPassword: "curta" }),
    );
    expect(res.status).toBe(400);
    expect(repoMock.changeOwnPassword).not.toHaveBeenCalled();
  });

  it("sucesso: troca a senha e reemite o cookie de sessão do dispositivo atual", async () => {
    authMock.requireSessionAuth.mockResolvedValue({
      id: 1,
      email: "a@b.com",
      role: "AUTHOR",
    });
    repoMock.changeOwnPassword.mockResolvedValue(undefined);

    const res = await POST(
      makeRequest({
        currentPassword: "senha-temporaria-123",
        newPassword: "nova-senha-forte-456",
      }),
    );

    expect(res.status).toBe(200);
    expect(repoMock.changeOwnPassword).toHaveBeenCalledWith(
      1,
      "senha-temporaria-123",
      "nova-senha-forte-456",
    );
    expect(authMock.setSessionCookie).toHaveBeenCalledWith({
      userId: 1,
      email: "a@b.com",
      role: "AUTHOR",
    });
  });

  it("401 quando a senha atual está errada (propagado do repositório)", async () => {
    authMock.requireSessionAuth.mockResolvedValue({
      id: 1,
      email: "a@b.com",
      role: "AUTHOR",
    });
    const err = new Error("Senha atual incorreta.") as Error & {
      status: number;
    };
    err.status = 401;
    repoMock.changeOwnPassword.mockRejectedValue(err);

    const res = await POST(
      makeRequest({ currentPassword: "errada", newPassword: "12345678" }),
    );
    expect(res.status).toBe(401);
    expect(authMock.setSessionCookie).not.toHaveBeenCalled();
  });
});
