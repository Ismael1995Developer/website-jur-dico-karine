/**
 * Compatibilidade legada LOCAL — `ensureLocalKarineTenant` contra um
 * PostgreSQL REAL, seguido do helper REAL `resolveTenantContext` (o mesmo
 * que o login e `requireTenantPermission` usam). Fora da suíte padrão:
 * pulado sem LOCAL_TENANT_TEST_URL.
 *
 * Escreve de verdade no banco (a rotina abre a própria transação), por isso
 * SÓ aceita um banco descartável local com nome terminado em `_test` — nunca
 * o karine_dev:
 *   createdb karine_setup_test && DATABASE_URL=<url> npx prisma migrate deploy
 *   LOCAL_TENANT_TEST_URL=<url> npx vitest run src/lib/tenant/local-dev-tenant.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

const dbUrl = process.env.LOCAL_TENANT_TEST_URL ?? "";
const isDisposableLocalDb =
  /@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl) &&
  /\/[^/?]+_test(\?|$)/.test(dbUrl);

// O helper usa o `prisma` global — aqui apontado para o banco descartável.
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: { db: { url: process.env.LOCAL_TENANT_TEST_URL } },
    }),
  };
});
vi.mock("@/lib/auth", () => {
  class AuthError extends Error {
    constructor(
      message: string,
      public status = 401,
    ) {
      super(message);
    }
  }
  return { AuthError, requireAuth: vi.fn(), requirePermission: vi.fn() };
});
vi.mock("@/lib/permissions/repository", () => ({
  getDepartmentPeerIds: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

describe.skipIf(!isDisposableLocalDb)(
  "tenant legado local — rotina + helper no PostgreSQL",
  () => {
    let prisma: PrismaClient;
    let local: typeof import("../../../prisma/local-dev-tenant");
    let resolveTenantContext: typeof import("./context").resolveTenantContext;
    const ids = { admin: 0, author: 0, invited: 0, inactive: 0, client: 0 };

    beforeAll(async () => {
      prisma = (await import("@/lib/prisma")).prisma;
      local = await import("../../../prisma/local-dev-tenant");
      ({ resolveTenantContext } = await import("./context"));

      // A trava aceita este banco (e é a mesma usada pelo script).
      expect(local.assertLocalDevDatabaseUrl({ DATABASE_URL: dbUrl })).toBe(
        dbUrl,
      );

      const stamp = Date.now();
      const user = (email: string, role: string, status: string) =>
        prisma.user.create({
          data: {
            name: email,
            email: `${email}-${stamp}@teste.local`,
            passwordHash: "hash-original",
            role,
            status,
          },
        });
      ids.admin = (await user("master", "ADMIN", "ACTIVE")).id;
      ids.author = (await user("autor", "AUTHOR", "ACTIVE")).id;
      ids.invited = (await user("convidado", "AUTHOR", "INVITED")).id;
      ids.inactive = (await user("inativo", "AUTHOR", "INACTIVE")).id;
      // Linha legada criada antes do tenant (tenantId NULL).
      ids.client = (
        await prisma.client.create({ data: { name: "Legado" } })
      ).id;
    });

    afterAll(async () => {
      await prisma?.$disconnect();
    });

    it("antes da rotina, o helper recusa com o erro do painel local", async () => {
      await expect(resolveTenantContext(ids.admin)).rejects.toThrow(
        "Usuário sem nenhum workspace (tenant) ativo.",
      );
    });

    it("cria tenant, unidade e memberships ativas, e preenche o tenantId legado", async () => {
      const report = await local.ensureLocalKarineTenant(prisma);

      expect(report).toMatchObject({
        tenantId: "karine",
        unitCreated: true,
        membershipsCreated: 3,
        membershipsReactivated: 0,
      });
      expect(report.backfilled.Client).toBeGreaterThanOrEqual(1);

      expect(
        await prisma.tenant.findUnique({ where: { id: "karine" } }),
      ).toMatchObject({
        slug: "karine",
        name: "Karine Paulino Advocacia",
        status: "ACTIVE",
      });
      expect(
        await prisma.tenantUnit.count({
          where: { tenantId: "karine", isPrimary: true },
        }),
      ).toBe(1);

      const memberships = await prisma.tenantMembership.findMany({
        where: { tenantId: "karine" },
      });
      const byUser = new Map(memberships.map((m) => [m.userId, m]));
      expect(byUser.get(ids.admin)).toMatchObject({
        role: "owner",
        active: true,
      });
      expect(byUser.get(ids.author)).toMatchObject({
        role: "member",
        active: true,
      });
      expect(byUser.get(ids.invited)?.active).toBe(true);
      // INACTIVE não pode logar — não recebe workspace.
      expect(byUser.has(ids.inactive)).toBe(false);

      expect(
        (await prisma.client.findUnique({ where: { id: ids.client } }))
          ?.tenantId,
      ).toBe("karine");
    });

    it("nunca toca em usuário/senha", async () => {
      const users = await prisma.user.findMany({
        where: { id: { in: Object.values(ids) } },
        select: { passwordHash: true },
      });
      expect(users.every((u) => u.passwordHash === "hash-original")).toBe(true);
    });

    it("é idempotente: rodar de novo não duplica nada nem refaz backfill", async () => {
      const report = await local.ensureLocalKarineTenant(prisma);

      expect(report).toEqual({
        tenantId: "karine",
        unitCreated: false,
        membershipsCreated: 0,
        membershipsReactivated: 0,
        backfilled: {},
      });
      expect(await prisma.tenant.count()).toBe(1);
      expect(await prisma.tenantUnit.count()).toBe(1);
    });

    it("membership desativada de quem pode usar o painel é reativada", async () => {
      await prisma.tenantMembership.update({
        where: { tenantId_userId: { tenantId: "karine", userId: ids.author } },
        data: { active: false },
      });

      const report = await local.ensureLocalKarineTenant(prisma);

      expect(report.membershipsReactivated).toBe(1);
    });

    it("depois da rotina, o helper real resolve o workspace karine (sem 403)", async () => {
      await expect(resolveTenantContext(ids.admin)).resolves.toMatchObject({
        tenantId: "karine",
        tenantSlug: "karine",
        membershipRole: "owner",
      });
      await expect(resolveTenantContext(ids.author)).resolves.toMatchObject({
        tenantId: "karine",
      });
      await expect(resolveTenantContext(ids.inactive)).rejects.toThrow(
        "Usuário sem nenhum workspace (tenant) ativo.",
      );
    });
  },
);
