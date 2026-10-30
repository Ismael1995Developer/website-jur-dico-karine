import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import type { EffectivePermissionSet } from "@/lib/permissions/engine";

const repoMock = vi.hoisted(() => ({
  getEffectivePermissions:
    vi.fn<(userId: number) => Promise<EffectivePermissionSet>>(),
  countActiveUsersManagers:
    vi.fn<(excludeUserId?: number) => Promise<number>>(),
}));
vi.mock("@/lib/permissions/repository", () => repoMock);

const userMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: userMock } }));

// getSession()/getCurrentUser() leem o cookie via next/headers, que exige um
// request-scope do Next inexistente ao chamar direto num teste de unidade.
const cookieStoreMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue(cookieStoreMock),
  // Sem Authorization: o caminho por chave de API (auth.api-key.test.ts)
  // nunca entra nestes testes de sessão.
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

const {
  assertCanGrant,
  assertCanGrantAll,
  assertNotLastUsersManager,
  AuthError,
  signToken,
  verifyToken,
  getCurrentUser,
  requireStaff,
  requirePermission,
  requireAuth,
} = await import("./auth");

describe("assertCanGrant — anti-escalada (Épico 50)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode conceder, sem sequer consultar o motor de permissões", async () => {
    await expect(
      assertCanGrant(1, "ADMIN", "users", "MANAGE"),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("permite conceder uma permissão que o próprio concedente possui", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(2, "AUTHOR", "clients", "VIEW"),
    ).resolves.toBeUndefined();
  });

  it("bloqueia conceder uma permissão que o concedente NÃO possui — núcleo do anti-escalada", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(new Map());
    await expect(
      assertCanGrant(2, "AUTHOR", "users", "MANAGE"),
    ).rejects.toThrow(AuthError);
  });

  it("não basta ter a MESMA ação em outro recurso — checagem é resource+action, não só action", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:manage", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrant(2, "AUTHOR", "users", "MANAGE"),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertCanGrantAll — anti-escalada em lote (Épico 50, bug do 'selecionar todas')", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ADMIN legado sempre pode, sem consultar o motor mesmo com muitos grants", async () => {
    const grants = Array.from({ length: 100 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll(1, "ADMIN", grants),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("array vazio não consulta o banco", async () => {
    await expect(assertCanGrantAll(2, "AUTHOR", [])).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("busca o conjunto efetivo do concedente UMA ÚNICA VEZ, mesmo com dezenas de grants — não uma consulta por item", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([
        ["clients:view", { scope: "ALL", isOverride: false }],
        ["processes:view", { scope: "ALL", isOverride: false }],
      ]),
    );
    const grants = Array.from({ length: 50 }, () => ({
      resource: "clients",
      action: "VIEW" as const,
    }));
    await expect(
      assertCanGrantAll(2, "AUTHOR", grants),
    ).resolves.toBeUndefined();
    expect(repoMock.getEffectivePermissions).toHaveBeenCalledTimes(1);
  });

  it("bloqueia no primeiro grant que o concedente não possui, sem precisar checar o resto", async () => {
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );
    await expect(
      assertCanGrantAll(2, "AUTHOR", [
        { resource: "clients", action: "VIEW" },
        { resource: "users", action: "MANAGE" },
      ]),
    ).rejects.toThrow(AuthError);
  });
});

describe("assertNotLastUsersManager — Épico 07/51", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permite quando ainda sobra ao menos 1 gestor de usuários além do alvo", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(1);
    await expect(assertNotLastUsersManager(5)).resolves.toBeUndefined();
    expect(repoMock.countActiveUsersManagers).toHaveBeenCalledWith(5);
  });

  it("bloqueia quando o usuário sendo removido/rebaixado é o último gestor", async () => {
    repoMock.countActiveUsersManagers.mockResolvedValue(0);
    await expect(assertNotLastUsersManager(5)).rejects.toThrow(AuthError);
  });
});

describe("signToken/verifyToken — BUG-002 (sem fallback hardcoded de JWT_SECRET)", () => {
  const ORIGINAL_SECRET = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  });

  it("assina e verifica corretamente quando JWT_SECRET está configurado", () => {
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const token = signToken({ userId: 1, email: "a@b.com", role: "ADMIN" });
    const payload = verifyToken(token);
    expect(payload?.userId).toBe(1);
    expect(payload?.role).toBe("ADMIN");
  });

  it("signToken lança (não assina com segredo previsível) quando JWT_SECRET está ausente", () => {
    delete process.env.JWT_SECRET;
    expect(() =>
      signToken({ userId: 1, email: "a@b.com", role: "ADMIN" }),
    ).toThrow(/JWT_SECRET/);
  });

  it("verifyToken lança (não trata como 'token inválido') quando JWT_SECRET está ausente", () => {
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    const token = signToken({ userId: 1, email: "a@b.com", role: "ADMIN" });
    delete process.env.JWT_SECRET;
    expect(() => verifyToken(token)).toThrow(/JWT_SECRET/);
  });

  it("um token forjado com o antigo valor hardcoded nunca é aceito", () => {
    process.env.JWT_SECRET = "segredo-real-da-producao";
    const forged = jwt.sign(
      { userId: 1, email: "atacante@x.com", role: "ADMIN" },
      "your-secret-key-here",
    );
    expect(verifyToken(forged)).toBeNull();
  });
});

describe("getCurrentUser/requireStaff — BUG-010 (cargo inativo não deve manter acesso)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  });

  function mockSession(userId: number) {
    const token = signToken({ userId, email: "u@x.com", role: "AUTHOR" });
    cookieStoreMock.get.mockReturnValue({ value: token });
  }

  const baseUserRow = {
    id: 1,
    name: "Fulano",
    email: "u@x.com",
    role: "AUTHOR", // legado — não é ADMIN/LAWYER, só o cargo novo dava acesso de staff
    bio: null,
    avatar: null,
    status: "ACTIVE",
    roleId: 10,
    managerId: null,
    primaryDepartmentId: null,
    mustChangePassword: false,
    sessionsInvalidatedAt: null,
    primaryDepartment: null,
  };

  it("cargo ATIVO: jobRoleName vem preenchido e requireStaff passa", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      jobRole: { name: "Secretaria", isActive: true },
    });

    const user = await getCurrentUser();
    expect(user?.jobRoleName).toBe("Secretaria");
    await expect(requireStaff()).resolves.toMatchObject({
      jobRoleName: "Secretaria",
    });
  });

  it("BUG-010: cargo DESATIVADO — jobRoleName vira null e requireStaff passa a bloquear", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      jobRole: { name: "Secretaria", isActive: false },
    });

    const user = await getCurrentUser();
    expect(user?.jobRoleName).toBeNull();
    await expect(requireStaff()).rejects.toThrow(AuthError);
  });

  it("papel legado ADMIN continua passando em requireStaff independente do cargo novo", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      role: "ADMIN",
      jobRole: { name: "Secretaria", isActive: false },
    });

    await expect(requireStaff()).resolves.toBeDefined();
  });
});

describe("requireStaff/requirePermission — BUG-009 (continuação): mustChangePassword bloqueia chamada direta de API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  });

  function mockSession(userId: number) {
    const token = signToken({ userId, email: "u@x.com", role: "AUTHOR" });
    cookieStoreMock.get.mockReturnValue({ value: token });
  }

  const baseUserRow = {
    id: 1,
    name: "Fulano",
    email: "u@x.com",
    role: "AUTHOR",
    bio: null,
    avatar: null,
    status: "ACTIVE",
    roleId: 10,
    managerId: null,
    primaryDepartmentId: null,
    sessionsInvalidatedAt: null,
    primaryDepartment: null,
    jobRole: { name: "Secretaria", isActive: true },
  };

  it("mustChangePassword=true: requireStaff() bloqueia com 403, antes chamada direta à API funcionava normalmente", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: true,
    });

    await expect(requireStaff()).rejects.toThrow(AuthError);
    await expect(requireStaff()).rejects.toMatchObject({ status: 403 });
  });

  it("mustChangePassword=true: requirePermission() bloqueia ANTES de sequer consultar o motor de permissões (fail-fast, nem ADMIN escapa)", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      role: "ADMIN",
      mustChangePassword: true,
    });

    await expect(requirePermission("clients", "VIEW")).rejects.toThrow(
      AuthError,
    );
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("mustChangePassword=false: requireStaff()/requirePermission() passam normalmente (sem regressão)", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: false,
    });
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["clients:view", { scope: "ALL", isOverride: false }]]),
    );

    await expect(requireStaff()).resolves.toBeDefined();
    await expect(requirePermission("clients", "VIEW")).resolves.toMatchObject({
      scope: "ALL",
    });
  });

  it("humano com escopo SELF continua SELF no VIEW — o alargamento é só da chave de agente", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      kind: "HUMAN",
      mustChangePassword: false,
    });
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([["agreements:view", { scope: "SELF", isOverride: false }]]),
    );

    await expect(
      requirePermission("agreements", "VIEW"),
    ).resolves.toMatchObject({
      scope: "SELF",
      user: { kind: "HUMAN" },
    });
  });

  it("mustChangePassword=true: requireAuth() puro NÃO bloqueia — é o que mantém /api/painel/perfil/senha acessível para o usuário conseguir trocar a senha", async () => {
    mockSession(1);
    userMock.findUnique.mockResolvedValue({
      ...baseUserRow,
      mustChangePassword: true,
    });

    await expect(requireAuth()).resolves.toMatchObject({
      mustChangePassword: true,
    });
  });
});
