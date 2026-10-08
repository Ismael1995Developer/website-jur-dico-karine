import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EffectivePermissionSet } from "@/lib/permissions/engine";

/**
 * Agente de IA autenticado por chave (`Authorization: Bearer lpk_…`) — o
 * caminho de `requireAuth()` sem sessão. A resolução da chave em si
 * (revogada/expirada/tenant) é testada em api-keys/resolve.test.ts; aqui, o
 * que o auth faz com ela: sessão vence, IA nunca é admin, recursos de
 * administração bloqueados, rotas só-sessão fechadas, limite por chave.
 */

const repoMock = vi.hoisted(() => ({
  getEffectivePermissions:
    vi.fn<(userId: number) => Promise<EffectivePermissionSet>>(),
  countActiveUsersManagers: vi.fn(),
}));
vi.mock("@/lib/permissions/repository", () => repoMock);

const userMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: userMock } }));

const resolveMock = vi.hoisted(() => ({
  API_KEY_RATE_LIMIT: { max: 3, windowMs: 60_000 },
  resolveApiKey: vi.fn(),
  touchApiKeyLastUsed: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/api-keys/resolve", () => resolveMock);

const cookieStoreMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
const headerStore = vi.hoisted(() => ({ value: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
  headers: vi.fn(async () => headerStore.value),
}));

const {
  AuthError,
  getCurrentUser,
  requireAuth,
  requireSessionAuth,
  requireAdmin,
  requirePermission,
  requireExportAccess,
  signToken,
} = await import("./auth");

const KEY = "lpk_1a2b3c4d_" + "x".repeat(43);

const aiRow = {
  id: 50,
  name: "Agente Financeiro",
  email: "ia@escritorio.local",
  role: "AUTHOR",
  bio: null,
  avatar: null,
  active: true,
  status: "ACTIVE",
  kind: "AI",
  roleId: 10,
  managerId: null,
  primaryDepartmentId: null,
  mustChangePassword: false,
  sessionsInvalidatedAt: null,
  jobRole: { name: "Agente IA", isActive: true },
  primaryDepartment: null,
};

let keySeq = 0;
function withApiKey(row: Record<string, unknown> = aiRow) {
  headerStore.value = new Headers({ authorization: `Bearer ${KEY}` });
  // keyId novo por teste: o limite por chave é em memória, por processo.
  resolveMock.resolveApiKey.mockResolvedValue({
    keyId: `key-${++keySeq}`,
    userId: 50,
    tenantId: "tenant-karine",
  });
  userMock.findUnique.mockResolvedValue(row);
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  cookieStoreMock.get.mockReturnValue(undefined);
  headerStore.value = new Headers();
  resolveMock.resolveApiKey.mockResolvedValue(null);
});

describe("requireAuth por chave de API", () => {
  it("sem sessão + chave válida: devolve o agente, no tenant da chave, via api-key", async () => {
    withApiKey();

    const user = await requireAuth();

    expect(resolveMock.resolveApiKey).toHaveBeenCalledWith(`Bearer ${KEY}`);
    expect(user).toMatchObject({
      id: 50,
      kind: "AI",
      via: "api-key",
      apiKeyTenantId: "tenant-karine",
      role: "AUTHOR",
    });
    expect(resolveMock.touchApiKeyLastUsed).toHaveBeenCalledTimes(1);
  });

  it("a sessão vence: com cookie válido, o header nem é lido", async () => {
    const token = signToken({ userId: 1, email: "k@x.com", role: "ADMIN" });
    cookieStoreMock.get.mockReturnValue({ value: token });
    headerStore.value = new Headers({ authorization: `Bearer ${KEY}` });
    userMock.findUnique.mockResolvedValue({
      ...aiRow,
      id: 1,
      kind: "HUMAN",
      role: "ADMIN",
    });

    const user = await requireAuth();

    expect(user).toMatchObject({ id: 1, kind: "HUMAN", via: "session" });
    expect(resolveMock.resolveApiKey).not.toHaveBeenCalled();
  });

  it("chave inválida, revogada ou expirada (resolve = null): 401, sem dizer o motivo", async () => {
    headerStore.value = new Headers({ authorization: `Bearer ${KEY}` });

    await expect(requireAuth()).rejects.toMatchObject({
      status: 401,
      message: "Não autenticado",
    });
    expect(userMock.findUnique).not.toHaveBeenCalled();
  });

  it("agente suspenso ou conta que não é de IA: 401", async () => {
    withApiKey({ ...aiRow, status: "SUSPENDED" });
    await expect(requireAuth()).rejects.toMatchObject({ status: 401 });

    withApiKey({ ...aiRow, kind: "HUMAN" });
    await expect(requireAuth()).rejects.toMatchObject({ status: 401 });
    expect(resolveMock.touchApiKeyLastUsed).not.toHaveBeenCalled();
  });

  it("acima do limite por chave: 429", async () => {
    withApiKey();
    for (let i = 0; i < resolveMock.API_KEY_RATE_LIMIT.max; i++) {
      await requireAuth();
    }
    await expect(requireAuth()).rejects.toMatchObject({ status: 429 });
  });
});

describe("agente de IA nunca administra (decisão de 2026-10-07)", () => {
  it("papel ADMIN gravado no banco não vale: requireAdmin = 403", async () => {
    withApiKey({ ...aiRow, role: "ADMIN" });

    await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });
  });

  it("users/roles/departments: 403 sem nem consultar o motor de permissões", async () => {
    for (const resource of ["users", "roles", "departments"]) {
      withApiKey();
      await expect(requirePermission(resource, "VIEW")).rejects.toThrow(
        AuthError,
      );
    }
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("módulos liberados pelo cargo passam, com o escopo do cargo", async () => {
    withApiKey();
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["finance:create", { scope: "ALL", isOverride: false }]]),
    );

    await expect(requirePermission("finance", "CREATE")).resolves.toMatchObject(
      { scope: "ALL", user: { kind: "AI" } },
    );
    await expect(requirePermission("processes", "DELETE")).rejects.toThrow(
      AuthError,
    );
  });

  it("exportação em massa é só de pessoas: 403 mesmo com cargo de equipe", async () => {
    withApiKey();

    await expect(requireExportAccess()).rejects.toMatchObject({ status: 403 });
  });
});

describe("rotas só-sessão e páginas", () => {
  it("requireSessionAuth ignora a chave: 401", async () => {
    withApiKey();

    await expect(requireSessionAuth()).rejects.toMatchObject({ status: 401 });
    expect(resolveMock.resolveApiKey).not.toHaveBeenCalled();
  });

  it("getCurrentUser (páginas do painel) recusa sessão de uma conta de IA", async () => {
    const token = signToken({ userId: 50, email: "ia@x.com", role: "AUTHOR" });
    cookieStoreMock.get.mockReturnValue({ value: token });
    userMock.findUnique.mockResolvedValue(aiRow);

    await expect(getCurrentUser()).resolves.toBeNull();
  });
});
