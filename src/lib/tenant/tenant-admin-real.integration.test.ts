/**
 * Fase 1.2B — fecha o gap conhecido registrado em FASE_1_2_EXECUCAO.md: até
 * aqui, "ADMIN legado nunca vira TENANT_ADMIN cross-tenant" só tinha prova
 * ESTRUTURAL (resolveTenantContext nunca depende de RBAC). Este arquivo
 * prova com um ADMIN de verdade, membro só do Tenant B, tentando enxergar
 * dados do Tenant Karine — real contra o banco paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/tenant-admin-real.integration.test.ts
 *
 * Observação técnica: `resolveTenantContext` só lê o cookie de seleção
 * quando o usuário tem MAIS de 1 membership ativa — com exatamente 1 (como
 * este teste monta), o cookie nunca é consultado, então dá para chamar a
 * função aqui sem precisar mockar `next/headers` (não haveria contexto de
 * request real neste teste de integração mesmo).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../prisma-client";
import { resolveTenantContext } from "@/lib/tenant/context";
import { getClient } from "@/lib/clientes/client-repository";
import { getEntry } from "@/lib/financeiro/finance-repository";
import { getAgreement } from "@/lib/acordos/repository";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = /legispro|paralelo/i.test(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2B — TENANT_ADMIN real entre dois tenants (banco paralelo)",
  () => {
    const prisma = createPrismaClient();

    const KARINE_TENANT_ID = "karine";
    const TENANT_B_ID = "test-tenant-b-admin-real";

    let adminB: { id: number };
    let clientKarine: { id: number };
    let entryKarine: { id: number };
    let agreementKarine: { id: number };
    let clientB: { id: number };

    beforeAll(async () => {
      if (!/legispro|paralelo/i.test(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: {
          id: TENANT_B_ID,
          slug: TENANT_B_ID,
          name: "Tenant B (admin real)",
        },
      });

      // ADMIN legado — role global de bypass de RBAC — mas membro SÓ do
      // Tenant B. É exatamente o cenário de risco descrito em
      // MULTITENANCY_SECURITY.md seção 3.
      adminB = await prisma.user.create({
        data: {
          name: "Admin Tenant B",
          email: `admin-b-${Date.now()}@teste-isolamento.local`,
          passwordHash: "x",
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: TENANT_B_ID, userId: adminB.id, role: "owner" },
      });

      clientB = await prisma.client.create({
        data: {
          type: "PF",
          name: "Cliente Tenant B (admin real)",
          tenantId: TENANT_B_ID,
        },
      });

      // Dados de referência do tenant Karine (pré-existentes desde a Fase
      // 1.1 — reaproveitados, nunca criados/alterados por este teste).
      const existingClient = await prisma.client.findFirst({
        where: { tenantId: KARINE_TENANT_ID },
      });
      const existingEntry = await prisma.financialEntry.findFirst({
        where: { tenantId: KARINE_TENANT_ID },
      });
      const existingAgreement = await prisma.agreement.findFirst({
        where: { tenantId: KARINE_TENANT_ID },
      });
      if (!existingClient || !existingEntry) {
        throw new Error(
          "Pré-condição do teste: rode o backfill da Fase 1.1 no banco paralelo antes (scripts/legispro-migration/backfill-karine-tenant.ts).",
        );
      }
      clientKarine = existingClient;
      entryKarine = existingEntry;
      agreementKarine = existingAgreement ?? { id: -1 };
    });

    afterAll(async () => {
      await prisma.client.deleteMany({ where: { tenantId: TENANT_B_ID } });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: TENANT_B_ID },
      });
      await prisma.user.delete({ where: { id: adminB.id } }).catch(() => {});
      await prisma.tenant
        .delete({ where: { id: TENANT_B_ID } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    it("resolveTenantContext resolve o ADMIN para o SEU tenant (B), nunca Karine", async () => {
      const tenant = await resolveTenantContext(adminB.id);
      expect(tenant.tenantId).toBe(TENANT_B_ID);
      expect(tenant.tenantId).not.toBe(KARINE_TENANT_ID);
    });

    it("ADMIN de Tenant B: Client de Tenant B → permitido", async () => {
      const tenant = await resolveTenantContext(adminB.id);
      const result = await getClient(clientB.id, tenant.tenantId);
      expect(result).not.toBeNull();
    });

    it("ADMIN de Tenant B: Client de Karine → bloqueado (null), mesmo sendo ADMIN", async () => {
      const tenant = await resolveTenantContext(adminB.id);
      const result = await getClient(clientKarine.id, tenant.tenantId);
      expect(result).toBeNull();
    });

    it("ADMIN de Tenant B: FinancialEntry de Karine → bloqueado (null), mesmo sendo ADMIN", async () => {
      const tenant = await resolveTenantContext(adminB.id);
      const result = await getEntry(entryKarine.id, tenant.tenantId);
      expect(result).toBeNull();
    });

    it("ADMIN de Tenant B: Agreement de Karine → bloqueado (null), mesmo sendo ADMIN", async () => {
      if (agreementKarine.id === -1) return; // sem acordo de referência no paralelo, pula
      const tenant = await resolveTenantContext(adminB.id);
      const result = await getAgreement(agreementKarine.id, tenant.tenantId);
      expect(result).toBeNull();
    });
  },
);
