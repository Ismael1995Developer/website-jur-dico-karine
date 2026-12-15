/**
 * Fase 1.1 — testes de isolamento multi-tenant / anti-IDOR (Etapa 14 do
 * plano). Estes testes só fazem sentido contra um banco real (verificam
 * comportamento do schema/constraints do Postgres, não lógica pura), então
 * ficam fora da suíte padrão: `describe.skipIf` os pula silenciosamente
 * (não falha) quando DATABASE_URL não aponta para o banco paralelo — a
 * mesma trava de segurança usada em scripts/legispro-migration/*.
 *
 * Rodar de propósito:
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/tenant-isolation.integration.test.ts
 *
 * NUNCA rodar contra produção — mesma trava de DATABASE_URL dos scripts de
 * migração (exige "legispro" ou "paralelo" no nome da URL).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../prisma-client";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = /legispro|paralelo/i.test(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.1 — isolamento multi-tenant (banco paralelo)",
  () => {
    const prisma = createPrismaClient();

    const TENANT_B_ID = "test-tenant-b-isolamento";
    const KARINE_TENANT_ID = "karine";

    let tenantB: { id: string };
    let userB: { id: number };
    let clientB: { id: number };

    beforeAll(async () => {
      // Confirma de novo, dentro do próprio teste, que não é produção nem o
      // banco de dev normal — defesa em profundidade além do skipIf acima.
      if (!/legispro|paralelo/i.test(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      tenantB = await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: {
          id: TENANT_B_ID,
          slug: TENANT_B_ID,
          name: "Tenant B (teste isolamento)",
        },
      });

      userB = await prisma.user.create({
        data: {
          name: "Usuário Tenant B",
          email: `user-b-${Date.now()}@teste-isolamento.local`,
          passwordHash: "x",
          role: "ADMIN",
          status: "ACTIVE",
        },
      });

      await prisma.tenantMembership.upsert({
        where: { tenantId_userId: { tenantId: tenantB.id, userId: userB.id } },
        update: {},
        create: { tenantId: tenantB.id, userId: userB.id, role: "owner" },
      });

      clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente Tenant B", tenantId: tenantB.id },
      });
    });

    afterAll(async () => {
      // Limpa só o que este teste criou (Tenant B) — nunca toca em dados do
      // tenant "karine". Cascade cuida de TenantUnit/TenantMembership.
      await prisma.client.deleteMany({ where: { tenantId: tenantB.id } });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: tenantB.id },
      });
      await prisma.user.delete({ where: { id: userB.id } }).catch(() => {});
      await prisma.tenant.delete({ where: { id: tenantB.id } }).catch(() => {});
      await prisma.$disconnect();
    });

    it("uma query filtrada por tenantId da Karine não retorna dados do Tenant B", async () => {
      const clients = await prisma.client.findMany({
        where: { tenantId: KARINE_TENANT_ID },
      });
      expect(clients.some((c) => c.id === clientB.id)).toBe(false);
    });

    it("uma query filtrada por tenantId do Tenant B não retorna dados da Karine", async () => {
      const clients = await prisma.client.findMany({
        where: { tenantId: tenantB.id },
      });
      expect(clients.every((c) => c.tenantId === tenantB.id)).toBe(true);
      expect(clients.some((c) => c.id === clientB.id)).toBe(true);
    });

    it("o usuário do Tenant B não tem TenantMembership no tenant da Karine (sem acesso implícito cross-tenant)", async () => {
      const membership = await prisma.tenantMembership.findUnique({
        where: {
          tenantId_userId: { tenantId: KARINE_TENANT_ID, userId: userB.id },
        },
      });
      expect(membership).toBeNull();
    });

    it("dois tenants podem ter Role com o mesmo nome (constraint global antiga foi trocada por composta [tenantId, name])", async () => {
      const roleKarine = await prisma.role.upsert({
        where: {
          tenantId_name: {
            tenantId: KARINE_TENANT_ID,
            name: "Administrador Teste Isolamento",
          },
        },
        update: {},
        create: {
          tenantId: KARINE_TENANT_ID,
          name: "Administrador Teste Isolamento",
        },
      });
      const roleB = await prisma.role.create({
        data: { tenantId: tenantB.id, name: "Administrador Teste Isolamento" },
      });

      expect(roleKarine.id).not.toBe(roleB.id);
      expect(roleKarine.name).toBe(roleB.name);

      await prisma.role.deleteMany({
        where: {
          name: "Administrador Teste Isolamento",
          tenantId: { in: [KARINE_TENANT_ID, tenantB.id] },
        },
      });
    });

    it("buscar um recurso do Tenant B pelo id, mas filtrando por tenantId da Karine, retorna null (simula IDOR bloqueado)", async () => {
      // Este é o padrão que o código de aplicação (rotas da API) precisará
      // adotar quando a resolução de tenant por sessão for implementada: nunca
      // `findUnique({ where: { id } })` sozinho, sempre combinar com o
      // tenantId resolvido no servidor.
      const found = await prisma.client.findFirst({
        where: { id: clientB.id, tenantId: KARINE_TENANT_ID },
      });
      expect(found).toBeNull();
    });
  },
);
