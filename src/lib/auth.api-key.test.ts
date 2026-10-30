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
  requireAuthOrAgentPermission,
  requireSessionAuth,
  requireAdmin,
  requirePermission,
  requireExportAccess,
  signToken,
} = await import("./auth");
const { RESOURCE_CATALOG, permissionKey } = await import(
  "@/lib/permissions/catalog"
);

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

  it("VIEW com escopo não-ALL lê o tenant inteiro; escrita fica no escopo do cargo", async () => {
    withApiKey();
    repoMock.getEffectivePermissions.mockResolvedValue(
      new Map([
        ["agreements:view", { scope: "SELF", isOverride: false }],
        ["agreements:edit", { scope: "ASSIGNED", isOverride: false }],
      ]),
    );

    await expect(
      requirePermission("agreements", "VIEW"),
    ).resolves.toMatchObject({ scope: "ALL", user: { kind: "AI" } });
    await expect(
      requirePermission("agreements", "EDIT"),
    ).resolves.toMatchObject({ scope: "ASSIGNED", user: { kind: "AI" } });
  });

  it("sem agreements:VIEW continua 403, mesmo sendo agente", async () => {
    withApiKey();
    repoMock.getEffectivePermissions.mockResolvedValue(new Map());

    await expect(requirePermission("agreements", "VIEW")).rejects.toMatchObject(
      {
        status: 403,
      },
    );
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

function grants(...keys: Array<[string, string, string?]>) {
  return new Map(
    keys.map(([resource, action, scope = "ALL"]) => [
      permissionKey(resource, action),
      { scope, isOverride: true },
    ]),
  ) as EffectivePermissionSet;
}

/** Chave nova a cada chamada (o limite do mock é 3 por chave) com a matriz
 * dada — agente sem cargo, só caixas marcadas. */
function asAgent(...keys: Array<[string, string, string?]>) {
  withApiKey({ ...aiRow, roleId: null, jobRole: null });
  repoMock.getEffectivePermissions.mockResolvedValue(grants(...keys));
}

describe("matriz do agente aplicada às chamadas por chave", () => {
  it("só Financeiro › Ver: lê o financeiro; escrita e outros módulos dão 403", async () => {
    asAgent(["finance", "VIEW"]);
    await expect(requirePermission("finance", "VIEW")).resolves.toMatchObject({
      scope: "ALL",
    });
    for (const action of [
      "CREATE",
      "EDIT",
      "DELETE",
      "EXPORT",
      "APPROVE",
    ] as const) {
      asAgent(["finance", "VIEW"]);
      await expect(requirePermission("finance", action)).rejects.toMatchObject({
        status: 403,
      });
    }
    for (const resource of [
      "clients",
      "agreements",
      "processes",
      "profitability",
      "marketing",
      "dashboard",
      "crm",
    ]) {
      asAgent(["finance", "VIEW"]);
      await expect(requirePermission(resource, "VIEW")).rejects.toMatchObject({
        status: 403,
      });
    }
  });

  const financeActions = RESOURCE_CATALOG.find(
    (r) => r.resource === "finance",
  )!.actions;

  it.each(financeActions)(
    "caixa Financeiro › %s libera só essa ação",
    async (granted) => {
      for (const action of financeActions) {
        asAgent(["finance", granted]);
        const check = requirePermission("finance", action);
        if (action === granted) await expect(check).resolves.toBeDefined();
        else await expect(check).rejects.toMatchObject({ status: 403 });
      }
    },
  );

  it.each(["SELF", "DEPARTMENT", "ALL"])(
    "VIEW do agente lê tudo; %s só vale na escrita",
    async (scope) => {
      withApiKey();
      repoMock.getEffectivePermissions.mockResolvedValue(
        grants(["finance", "VIEW", scope], ["finance", "EDIT", scope]),
      );
      await expect(requirePermission("finance", "VIEW")).resolves.toMatchObject(
        { scope: "ALL" },
      );
      await expect(requirePermission("finance", "EDIT")).resolves.toMatchObject(
        { scope },
      );
    },
  );

  it("Rentabilidade e Marketing seguem as próprias caixas", async () => {
    const matrix: Array<[string, string]> = [
      ["profitability", "VIEW"],
      ["marketing", "CREATE"],
    ];
    asAgent(...matrix);
    await expect(
      requirePermission("profitability", "VIEW"),
    ).resolves.toBeDefined();
    asAgent(...matrix);
    await expect(
      requirePermission("profitability", "EXPORT"),
    ).rejects.toMatchObject({ status: 403 });
    asAgent(...matrix);
    await expect(
      requirePermission("marketing", "CREATE"),
    ).resolves.toBeDefined();
    asAgent(...matrix);
    await expect(requirePermission("marketing", "EDIT")).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("rotas de apoio: requireAuthOrAgentPermission", () => {
  it("pessoa autenticada passa sem consultar a matriz (como antes)", async () => {
    const token = signToken({ userId: 1, email: "k@x.com", role: "LAWYER" });
    cookieStoreMock.get.mockReturnValue({ value: token });
    userMock.findUnique.mockResolvedValue({
      ...aiRow,
      id: 1,
      kind: "HUMAN",
      role: "LAWYER",
    });

    await expect(
      requireAuthOrAgentPermission(["processes", "VIEW"]),
    ).resolves.toMatchObject({ id: 1, kind: "HUMAN" });
    expect(repoMock.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("agente só com Financeiro › Ver: 403", async () => {
    withApiKey();
    repoMock.getEffectivePermissions.mockResolvedValue(
      grants(["finance", "VIEW"]),
    );
    await expect(
      requireAuthOrAgentPermission(["processes", "VIEW"], ["hearings", "VIEW"]),
    ).rejects.toMatchObject({
      status: 403,
      message:
        "Acesso negado: sem permissão para processes:view ou hearings:view",
    });
  });

  it("agente com uma das caixas: passa", async () => {
    withApiKey();
    repoMock.getEffectivePermissions.mockResolvedValue(
      grants(["hearings", "VIEW"]),
    );
    await expect(
      requireAuthOrAgentPermission(["processes", "VIEW"], ["hearings", "VIEW"]),
    ).resolves.toMatchObject({ kind: "AI" });
  });

  it("sem autenticação: 401", async () => {
    await expect(
      requireAuthOrAgentPermission(["processes", "VIEW"]),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe("log de acesso por chave (stdout, sem segredo)", () => {
  function captureStdout() {
    const lines: string[] = [];
    const spy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk: string | Uint8Array) => {
        lines.push(String(chunk));
        return true;
      });
    return { lines, restore: () => spy.mockRestore() };
  }

  it("acesso aceito: id da chave, agente, tenant, método e caminho — nunca a chave", async () => {
    const out = captureStdout();
    withApiKey();
    headerStore.value.set("x-lp-request-method", "GET");
    headerStore.value.set("x-lp-request-path", "/api/painel/financeiro/resumo");

    await requireAuth();
    out.restore();

    expect(out.lines).toHaveLength(1);
    const line = JSON.parse(out.lines[0]);
    expect(line).toMatchObject({
      event: "API_KEY_ACCESS",
      keyId: expect.stringMatching(/^key-/),
      userId: 50,
      tenantId: "tenant-karine",
      method: "GET",
      path: "/api/painel/financeiro/resumo",
    });
    expect(out.lines[0]).not.toContain(KEY);
    expect(out.lines[0]).not.toContain("Bearer");
  });

  it("chave recusada: API_KEY_REJECTED sem dado da chave", async () => {
    const out = captureStdout();
    headerStore.value = new Headers({ authorization: `Bearer ${KEY}` });

    await expect(requireAuth()).rejects.toMatchObject({ status: 401 });
    out.restore();

    expect(JSON.parse(out.lines[0])).toMatchObject({
      event: "API_KEY_REJECTED",
    });
    expect(out.lines[0]).not.toContain("lpk_");
  });

  it("sem header de chave (navegador sem sessão): nada no log", async () => {
    const out = captureStdout();
    await expect(requireAuth()).rejects.toMatchObject({ status: 401 });
    out.restore();
    expect(out.lines).toHaveLength(0);
  });

  it("limite estourado: API_KEY_RATE_LIMITED", async () => {
    withApiKey();
    for (let i = 0; i < resolveMock.API_KEY_RATE_LIMIT.max; i++) {
      await requireAuth();
    }
    const out = captureStdout();
    await expect(requireAuth()).rejects.toMatchObject({ status: 429 });
    out.restore();
    expect(JSON.parse(out.lines[0])).toMatchObject({
      event: "API_KEY_RATE_LIMITED",
    });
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
