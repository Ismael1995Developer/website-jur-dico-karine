/**
 * Agente de IA de ponta a ponta contra PostgreSQL REAL: cadastro do agente
 * (users/repository), geração/revogação de chave (api-keys/repository) e a
 * chave autenticando nos guards REAIS (`requireTenantPermission`,
 * `requirePermission`) — só `next/headers` é simulado. Fora da suíte padrão:
 * pulado sem AI_KEYS_TEST_URL.
 *
 * Escreve de verdade no banco, por isso SÓ aceita um banco descartável local
 * com nome terminado em `_test` — nunca o karine_dev:
 *   createdb karine_aikeys_test && DATABASE_URL=<url> npx prisma migrate deploy
 *   AI_KEYS_TEST_URL=<url> npx vitest run src/lib/api-keys/api-keys.integration.test.ts
 */
import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { PrismaClient } from "@prisma/client";

const dbUrl = process.env.AI_KEYS_TEST_URL ?? "";
const isDisposableLocalDb =
  /@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl) &&
  /\/[^/?]+_test(\?|$)/.test(dbUrl);

// Todo código de produção usa o `prisma` global — aqui, o banco descartável
// (ou um endereço inalcançável quando o teste é pulado).
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.AI_KEYS_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

// Sem sessão (nenhum cookie); o header Authorization é o da "requisição".
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
  headers: vi.fn(async () => request.headers),
}));

describe.skipIf(!isDisposableLocalDb)(
  "agente de IA — cadastro, chave e acesso pela API no PostgreSQL",
  () => {
    let prisma: PrismaClient;
    let users: typeof import("@/lib/users/repository");
    let keys: typeof import("./repository");
    let auth: typeof import("@/lib/auth");
    let tenantCtx: typeof import("@/lib/tenant/context");

    const tag = randomUUID().slice(0, 8);
    const ids = {
      tenant: "",
      otherTenant: "",
      admin: 0,
      human: 0,
      agentRole: 0,
      adminRole: 0,
    };

    function callWith(key: string | null) {
      request.headers = new Headers(
        key ? { authorization: `Bearer ${key}` } : {},
      );
    }

    async function newAgent(email: string, tenantId = ids.tenant) {
      const { userId, tempPassword } = await users.createUser(
        {
          kind: "AI",
          name: `Agente ${email}`,
          email: `${email}-${tag}@teste.local`,
          jobRoleId: ids.agentRole,
          additionalDepartmentIds: [],
          status: "INVITED",
          permissions: [
            // Bloqueados para IA: nunca viram override.
            {
              resource: "users",
              action: "MANAGE",
              granted: true,
              scope: "ALL",
            },
            {
              resource: "roles",
              action: "MANAGE",
              granted: true,
              scope: "ALL",
            },
            // Módulo: vira override normalmente.
            {
              resource: "processes",
              action: "VIEW",
              granted: true,
              scope: "ALL",
            },
          ],
        },
        ids.admin,
        { tenantId },
      );
      expect(tempPassword).toBeNull();
      return userId;
    }

    beforeAll(async () => {
      prisma = (await import("@/lib/prisma")).prisma;
      users = await import("@/lib/users/repository");
      keys = await import("./repository");
      auth = await import("@/lib/auth");
      tenantCtx = await import("@/lib/tenant/context");

      const tenant = await prisma.tenant.create({
        data: { slug: `ia-${tag}`, name: `Escritório ${tag}` },
      });
      const other = await prisma.tenant.create({
        data: { slug: `ia-outro-${tag}`, name: `Outro ${tag}` },
      });
      ids.tenant = tenant.id;
      ids.otherTenant = other.id;

      const admin = await prisma.user.create({
        data: {
          name: "Dra. Admin",
          email: `admin-${tag}@teste.local`,
          passwordHash: "x",
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
      const human = await prisma.user.create({
        data: {
          name: "Secretária",
          email: `pessoa-${tag}@teste.local`,
          passwordHash: "x",
          status: "ACTIVE",
        },
      });
      ids.admin = admin.id;
      ids.human = human.id;
      await prisma.tenantMembership.createMany({
        data: [
          { tenantId: tenant.id, userId: admin.id, role: "owner" },
          { tenantId: tenant.id, userId: human.id },
        ],
      });

      const perm = (resource: string, action: string) =>
        prisma.permission.upsert({
          where: { resource_action: { resource, action } },
          update: {},
          create: { resource, action },
        });
      const grants = [
        await perm("finance", "VIEW"),
        await perm("finance", "CREATE"),
        await perm("users", "VIEW"),
        await perm("users", "MANAGE"),
      ];
      // Cargo do agente concede, de propósito, também users:* — a trava da
      // IA tem que valer mesmo com o cargo concedendo.
      const agentRole = await prisma.role.create({
        data: {
          tenantId: tenant.id,
          name: `Agente IA ${tag}`,
          permissions: {
            create: grants.map((p) => ({ permissionId: p.id, scope: "ALL" })),
          },
        },
      });
      const adminRole = await prisma.role.create({
        data: { tenantId: other.id, name: "Administrador" },
      });
      ids.agentRole = agentRole.id;
      ids.adminRole = adminRole.id;
    });

    afterAll(async () => {
      if (!prisma) return;
      const tenantIds = [ids.tenant, ids.otherTenant].filter(Boolean);
      const members = await prisma.tenantMembership.findMany({
        where: { tenantId: { in: tenantIds } },
        select: { userId: true },
      });
      const userIds = members.map((m) => m.userId);
      await prisma.auditLog.deleteMany({
        where: {
          OR: [{ tenantId: { in: tenantIds } }, { actorId: { in: userIds } }],
        },
      });
      await prisma.userPermissionOverride.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.role.deleteMany({ where: { tenantId: { in: tenantIds } } });
      await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      await prisma.$disconnect();
    });

    beforeEach(() => callWith(null));

    it("cadastro do agente: sem senha utilizável, ativo, AUTHOR, no tenant de quem criou, sem override de administração", async () => {
      const agentId = await newAgent("cadastro");

      const row = await prisma.user.findUniqueOrThrow({
        where: { id: agentId },
        include: {
          tenantMemberships: true,
          permissionOverrides: { include: { permission: true } },
        },
      });
      expect(row).toMatchObject({
        kind: "AI",
        status: "ACTIVE",
        active: true,
        role: "AUTHOR",
        mustChangePassword: false,
        bookable: false,
      });
      expect(row.tenantMemberships.map((m) => m.tenantId)).toEqual([
        ids.tenant,
      ]);
      expect(row.permissionOverrides.map((o) => o.permission.resource)).toEqual(
        ["processes"],
      );
    });

    it("agente não pode ter o cargo Administrador nem senha", async () => {
      await expect(
        users.createUser(
          {
            kind: "AI",
            name: "Agente admin",
            email: `admin-ia-${tag}@teste.local`,
            jobRoleId: ids.adminRole,
            additionalDepartmentIds: [],
            status: "ACTIVE",
            permissions: [],
          },
          ids.admin,
          { tenantId: ids.tenant },
        ),
      ).rejects.toThrow(/Administrador/);
      await expect(
        users.createUser(
          {
            kind: "AI",
            name: "Agente com senha",
            email: `senha-ia-${tag}@teste.local`,
            password: "senha-qualquer-123",
            additionalDepartmentIds: [],
            status: "ACTIVE",
            permissions: [],
          },
          ids.admin,
          { tenantId: ids.tenant },
        ),
      ).rejects.toThrow(/não tem senha/);
    });

    it("a chave autentica nos guards reais: módulo do cargo passa, administração nunca", async () => {
      const agentId = await newAgent("acesso");
      const { key, apiKey } = await keys.createAgentApiKey(
        agentId,
        { tenantId: ids.tenant, actorId: ids.admin },
        { name: "Claude — financeiro", expiresInDays: 90 },
      );
      expect(key.startsWith(`${apiKey.prefix}_`)).toBe(true);

      // No banco: só hash e prefixo; na auditoria, nunca a chave.
      const stored = await prisma.userApiKey.findUniqueOrThrow({
        where: { id: apiKey.id },
      });
      expect(stored.keyHash).not.toContain(key);
      expect(JSON.stringify(stored)).not.toContain(key);
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: "API_KEY_CREATED", entityId: String(agentId) },
      });
      expect(audit.tenantId).toBe(ids.tenant);
      expect(JSON.stringify(audit.changes)).not.toContain(key);

      callWith(key);
      const ctx = await tenantCtx.requireTenantPermission("finance", "CREATE");
      expect(ctx.user).toMatchObject({
        id: agentId,
        kind: "AI",
        via: "api-key",
        role: "AUTHOR",
      });
      expect(ctx.tenant.tenantId).toBe(ids.tenant);
      expect(ctx.scope).toBe("ALL");

      await expect(
        auth.requirePermission("users", "VIEW"),
      ).rejects.toMatchObject({ status: 403 });
      await expect(auth.requireAdmin()).rejects.toMatchObject({ status: 403 });
      await expect(auth.requireSessionAuth()).rejects.toMatchObject({
        status: 401,
      });
      // users:VIEW do cargo também some do conjunto efetivo (hasPermission).
      await expect(
        auth.hasPermission(agentId, "users", "VIEW"),
      ).resolves.toMatchObject({ allowed: false });

      const used = await prisma.userApiKey.findUniqueOrThrow({
        where: { id: apiKey.id },
      });
      expect(used.lastUsedAt).not.toBeNull();
    });

    it("revogada, expirada, agente suspenso ou vínculo desativado: 401", async () => {
      const scope = { tenantId: ids.tenant, actorId: ids.admin };
      const agentId = await newAgent("bloqueios");
      const make = () =>
        keys.createAgentApiKey(agentId, scope, {
          name: "teste",
          expiresInDays: null,
        });

      // Revogada (idempotente: auditoria só uma vez).
      const revoked = await make();
      await keys.revokeAgentApiKey(agentId, revoked.apiKey.id, scope);
      const again = await keys.revokeAgentApiKey(
        agentId,
        revoked.apiKey.id,
        scope,
      );
      expect(again.status).toBe("REVOKED");
      expect(
        await prisma.auditLog.count({
          where: { action: "API_KEY_REVOKED", entityId: String(agentId) },
        }),
      ).toBe(1);
      callWith(revoked.key);
      await expect(auth.requireAuth()).rejects.toMatchObject({ status: 401 });

      // Expirada.
      const expired = await make();
      await prisma.userApiKey.update({
        where: { id: expired.apiKey.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      callWith(expired.key);
      await expect(auth.requireAuth()).rejects.toMatchObject({ status: 401 });

      // Agente suspenso: a chave ativa para de valer, volta ao reativar.
      const live = await make();
      callWith(live.key);
      await expect(auth.requireAuth()).resolves.toMatchObject({ id: agentId });
      await prisma.user.update({
        where: { id: agentId },
        data: { status: "SUSPENDED", active: false },
      });
      await expect(auth.requireAuth()).rejects.toMatchObject({ status: 401 });
      await prisma.user.update({
        where: { id: agentId },
        data: { status: "ACTIVE", active: true },
      });
      await expect(auth.requireAuth()).resolves.toMatchObject({ id: agentId });

      // Vínculo com o tenant da chave desativado.
      await prisma.tenantMembership.updateMany({
        where: { userId: agentId, tenantId: ids.tenant },
        data: { active: false },
      });
      await expect(auth.requireAuth()).rejects.toMatchObject({ status: 401 });
    });

    it("gestão: só agente de IA do próprio tenant, ativo, até 5 chaves ativas", async () => {
      const scope = { tenantId: ids.tenant, actorId: ids.admin };
      const input = { name: "teste", expiresInDays: 30 as const };

      await expect(
        keys.createAgentApiKey(ids.human, scope, input),
      ).rejects.toMatchObject({ status: 400 });

      const outsider = await newAgent("outro-tenant", ids.otherTenant);
      await expect(
        keys.createAgentApiKey(outsider, scope, input),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        keys.listAgentApiKeys(outsider, scope),
      ).rejects.toMatchObject({ status: 404 });

      const agentId = await newAgent("teto");
      for (let i = 0; i < keys.MAX_ACTIVE_KEYS_PER_AGENT; i++) {
        await keys.createAgentApiKey(agentId, scope, input);
      }
      await expect(
        keys.createAgentApiKey(agentId, scope, input),
      ).rejects.toMatchObject({ status: 409 });
      const list = await keys.listAgentApiKeys(agentId, scope);
      expect(list).toHaveLength(keys.MAX_ACTIVE_KEYS_PER_AGENT);
      expect(list.every((k) => k.status === "ACTIVE")).toBe(true);
      expect(JSON.stringify(list)).not.toMatch(/keyHash/);

      await prisma.user.update({
        where: { id: agentId },
        data: { status: "INACTIVE", active: false },
      });
      await keys.revokeAgentApiKey(agentId, list[0].id, scope);
      await expect(
        keys.createAgentApiKey(agentId, scope, input),
      ).rejects.toThrow(/não está ativo/);
    });

    it("login recusa conta de IA (mesma resposta de senha errada)", async () => {
      const { POST } = await import("@/app/api/auth/login/route");
      const agent = await prisma.user.findUniqueOrThrow({
        where: { id: await newAgent("login") },
      });
      const { NextRequest } = await import("next/server");
      const res = await POST(
        new NextRequest("http://localhost/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: agent.email, password: "x" }),
        }),
      );
      expect(res.status).toBe(401);
      await expect(res.json()).resolves.toEqual({
        error: "E-mail ou senha incorretos.",
      });
    });
  },
);
