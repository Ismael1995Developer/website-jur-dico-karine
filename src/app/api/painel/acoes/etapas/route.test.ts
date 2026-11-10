import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Gestão de etapas do Kanban: a barreira é o `requireAdmin` NO SERVIDOR —
 * esconder o botão na interface não basta. Usuário sem permissão (ou agente
 * de IA) recebe 403 e o repositório nem é chamado.
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireAdmin: vi.fn(),
    requirePermission: vi.fn(),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const repoMock = vi.hoisted(() => ({
  canManageActionStages: vi.fn(
    (user: { role: string; kind?: string }) =>
      user.role === "ADMIN" && user.kind !== "AI",
  ),
  createLegalActionStage: vi.fn(),
  listLegalActionStages: vi.fn().mockResolvedValue([]),
  updateLegalActionStage: vi.fn(),
  deleteLegalActionStage: vi.fn(),
  reorderLegalActionStages: vi.fn(),
}));
vi.mock("@/lib/acoes/stage-repository", () => repoMock);

const etapas = await import("./route");
const etapa = await import("./[stageId]/route");
const ordem = await import("./ordem/route");

const forbidden = () =>
  new authMock.AuthError("Acesso restrito a administradores", 403);

function req(url: string, method: string, body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const params = (stageId: string) => ({ params: Promise.resolve({ stageId }) });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("etapas do Kanban — permissão no backend", () => {
  it("não-admin: criar, editar, excluir e reordenar ⇒ 403 sem tocar no banco", async () => {
    authMock.requireAdmin.mockRejectedValue(forbidden());

    const responses = await Promise.all([
      etapas.POST(req("/api/painel/acoes/etapas", "POST", { name: "X Y" })),
      etapa.PATCH(
        req("/api/painel/acoes/etapas/5", "PATCH", { name: "Z" }),
        params("5"),
      ),
      etapa.DELETE(
        req("/api/painel/acoes/etapas/5?transferTo=7", "DELETE"),
        params("5"),
      ),
      ordem.PUT(
        req("/api/painel/acoes/etapas/ordem", "PUT", { stageIds: [2, 1] }),
      ),
    ]);

    expect(responses.map((res) => res.status)).toEqual([403, 403, 403, 403]);
    expect(repoMock.createLegalActionStage).not.toHaveBeenCalled();
    expect(repoMock.updateLegalActionStage).not.toHaveBeenCalled();
    expect(repoMock.deleteLegalActionStage).not.toHaveBeenCalled();
    expect(repoMock.reorderLegalActionStages).not.toHaveBeenCalled();
  });

  it("admin: DELETE repassa o destino da transferência", async () => {
    authMock.requireAdmin.mockResolvedValue({ id: 9, role: "ADMIN" });
    repoMock.deleteLegalActionStage.mockResolvedValue({ transferred: 3 });
    const res = await etapa.DELETE(
      req("/api/painel/acoes/etapas/5?transferTo=7", "DELETE"),
      params("5"),
    );
    expect(res.status).toBe(200);
    expect(repoMock.deleteLegalActionStage).toHaveBeenCalledWith(5, 7, 9);
  });

  it("admin: nome vazio ⇒ 400 com mensagem legível", async () => {
    authMock.requireAdmin.mockResolvedValue({ id: 9, role: "ADMIN" });
    const res = await etapas.POST(
      req("/api/painel/acoes/etapas", "POST", { name: "  " }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/nome da etapa/i);
    expect(repoMock.createLegalActionStage).not.toHaveBeenCalled();
  });

  it("GET com contagem: só administrador recebe os totais", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 3, role: "EDITOR", kind: "HUMAN" },
    });
    await etapas.GET(req("/api/painel/acoes/etapas?withCounts=1", "GET"));
    expect(repoMock.listLegalActionStages).toHaveBeenCalledWith({
      withCounts: false,
    });
  });
});
