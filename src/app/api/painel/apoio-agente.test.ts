import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rotas de apoio antes abertas a qualquer chave válida: cada uma pede, para
 * agente de IA, a caixa do módulo correspondente (pessoas como antes — ver
 * `requireAuthOrAgentPermission` em auth.api-key.test.ts). */

const authMock = vi.hoisted(() => ({
  requireAuthOrAgentPermission: vi.fn(),
  AuthError: class AuthError extends Error {
    constructor(
      message: string,
      public status = 401,
    ) {
      super(message);
    }
  },
}));
vi.mock("@/lib/auth", () => authMock);

const prismaMock = vi.hoisted(() => ({
  user: { findMany: vi.fn().mockResolvedValue([]) },
  process: { findMany: vi.fn().mockResolvedValue([]) },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const partesMock = vi.hoisted(() => ({
  listAdverseParties: vi.fn().mockResolvedValue([]),
  createAdverseParty: vi.fn(),
  createAdversePartySchema: { safeParse: vi.fn() },
}));
vi.mock("@/lib/partes/repository", () => partesMock);

vi.mock("@/lib/djen/client", () => ({
  fetchPublicacoes: vi.fn().mockResolvedValue([]),
}));

const usuariosBasico = await import("./usuarios/basico/route");
const advogados = await import("./advogados/route");
const partes = await import("./partes-contrarias/route");
const publicacoes = await import("./publicacoes/route");

const url = (path: string) => `https://exemplo.test/api/painel${path}`;

const CASES = [
  {
    name: "GET /usuarios/basico",
    call: () => usuariosBasico.GET(),
    grants: [["agenda", "VIEW"]],
  },
  {
    name: "GET /advogados",
    call: () => advogados.GET(),
    grants: [
      ["processes", "VIEW"],
      ["hearings", "VIEW"],
    ],
  },
  {
    name: "GET /partes-contrarias",
    call: () => partes.GET(new NextRequest(url("/partes-contrarias?q=ACME"))),
    grants: [["processes", "VIEW"]],
  },
  {
    name: "POST /partes-contrarias",
    call: () =>
      partes.POST(
        new NextRequest(url("/partes-contrarias"), {
          method: "POST",
          body: JSON.stringify({ name: "ACME" }),
        }),
      ),
    grants: [
      ["processes", "CREATE"],
      ["processes", "EDIT"],
    ],
  },
  {
    name: "GET /publicacoes",
    call: () => publicacoes.GET(new NextRequest(url("/publicacoes"))),
    grants: [["processes", "VIEW"]],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("rotas de apoio exigem a caixa do módulo para agente de IA", () => {
  it.each(CASES)("$name pede $grants", async ({ call, grants }) => {
    authMock.requireAuthOrAgentPermission.mockResolvedValue({ id: 1 });
    partesMock.createAdversePartySchema.safeParse.mockReturnValue({
      success: false,
      error: { issues: [] },
    });
    await call();
    expect(authMock.requireAuthOrAgentPermission).toHaveBeenCalledWith(
      ...grants,
    );
  });

  it.each(CASES)(
    "$name: 403 do guard, sem tocar no banco",
    async ({ call }) => {
      authMock.requireAuthOrAgentPermission.mockRejectedValue(
        new authMock.AuthError("Acesso negado", 403),
      );
      const res = await call();
      expect(res.status).toBe(403);
      expect(prismaMock.user.findMany).not.toHaveBeenCalled();
      expect(partesMock.listAdverseParties).not.toHaveBeenCalled();
      expect(partesMock.createAdverseParty).not.toHaveBeenCalled();
    },
  );
});
