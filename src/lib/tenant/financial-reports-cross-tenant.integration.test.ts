/**
 * Fase 1.2C — cenário financeiro real contra o banco PARALELO: Tenant A
 * (Receita 10.000 / Despesa 2.000) e Tenant B (Receita 50.000 / Despesa
 * 20.000), provando que Dashboard e Rentabilidade nunca somam os dois
 * tenants juntos (ex.: NUNCA 60.000) — mesmo padrão dos arquivos irmãos
 * (`mt1-cross-tenant.integration.test.ts`, `mt2-cross-tenant.integration.test.ts`):
 * `describe.skipIf` fora do paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/financial-reports-cross-tenant.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../prisma-client";
import { computeDashboardFinance } from "@/lib/dashboard/repository";
import { dashboardPeriods } from "@/lib/dashboard/date";
import {
  getProfitabilitySummary,
  getClientProfitability,
} from "@/lib/rentabilidade/repository";
import { resolveRentabilidadePeriod } from "@/lib/rentabilidade/period";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = /legispro|paralelo/i.test(dbUrl);

describe.skipIf(!isParaleloDb)(
  "Fase 1.2C — relatórios financeiros tenant-safe (banco paralelo)",
  () => {
    const prisma = createPrismaClient();

    const TENANT_A_ID = "test-tenant-a-fin";
    const TENANT_B_ID = "test-tenant-b-fin";
    // Mês fixo (não depende da data real do sistema) — todo lançamento cai
    // dentro dele, tanto para o Dashboard ("mês corrente" via `now`) quanto
    // para a Rentabilidade (período "custom" explícito).
    const NOW = new Date("2026-06-15T12:00:00-03:00");
    const PERIOD_FROM = "2026-06-01";
    const PERIOD_TO = "2026-06-30";
    const PAID_AT = new Date("2026-06-10T12:00:00-03:00");

    let clientA: { id: number };
    let clientB: { id: number };
    let processA: { id: number };

    beforeAll(async () => {
      if (!/legispro|paralelo/i.test(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }

      await prisma.tenant.upsert({
        where: { id: TENANT_A_ID },
        update: {},
        create: { id: TENANT_A_ID, slug: TENANT_A_ID, name: "Tenant A (Fin)" },
      });
      await prisma.tenant.upsert({
        where: { id: TENANT_B_ID },
        update: {},
        create: { id: TENANT_B_ID, slug: TENANT_B_ID, name: "Tenant B (Fin)" },
      });

      clientA = await prisma.client.create({
        data: { type: "PF", name: "Cliente Tenant A", tenantId: TENANT_A_ID },
      });
      clientB = await prisma.client.create({
        data: { type: "PF", name: "Cliente Tenant B", tenantId: TENANT_B_ID },
      });
      // Processo do Tenant A — usado no teste de filtro combinado
      // (tenant + clientId), já que `processFilter` aplica o filtro de
      // `clientId` via relação `process`, não via `FinancialEntry.clientId`
      // direto (ver `FINANCIAL_METRICS_CATALOG.md` seção 8).
      processA = await prisma.process.create({
        data: { clientId: clientA.id, area: "civil", tenantId: TENANT_A_ID },
      });

      // Tenant A: Receita 10.000, Despesa 2.000 → Saldo/Resultado esperado 8.000.
      await prisma.financialEntry.create({
        data: {
          type: "receita",
          description: "Receita Tenant A",
          amount: 10_000,
          dueDate: PAID_AT,
          paidAt: PAID_AT,
          clientId: clientA.id,
          processId: processA.id,
          tenantId: TENANT_A_ID,
        },
      });
      await prisma.financialEntry.create({
        data: {
          type: "despesa",
          description: "Despesa Tenant A",
          amount: 2_000,
          dueDate: PAID_AT,
          paidAt: PAID_AT,
          tenantId: TENANT_A_ID,
        },
      });

      // Tenant B: Receita 50.000, Despesa 20.000 — nunca deve aparecer
      // misturado com o Tenant A (nem em soma, ex.: 60.000/22.000).
      await prisma.financialEntry.create({
        data: {
          type: "receita",
          description: "Receita Tenant B",
          amount: 50_000,
          dueDate: PAID_AT,
          paidAt: PAID_AT,
          clientId: clientB.id,
          tenantId: TENANT_B_ID,
        },
      });
      await prisma.financialEntry.create({
        data: {
          type: "despesa",
          description: "Despesa Tenant B",
          amount: 20_000,
          dueDate: PAID_AT,
          paidAt: PAID_AT,
          tenantId: TENANT_B_ID,
        },
      });
    });

    afterAll(async () => {
      await prisma.financialEntry.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.process.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.client.deleteMany({
        where: { tenantId: { in: [TENANT_A_ID, TENANT_B_ID] } },
      });
      await prisma.tenant
        .deleteMany({ where: { id: { in: [TENANT_A_ID, TENANT_B_ID] } } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    describe("Dashboard (computeDashboardFinance)", () => {
      it("Tenant A mostra EXATAMENTE seus próprios valores, nunca o do Tenant B", async () => {
        const periods = dashboardPeriods(NOW);
        const financeA = await computeDashboardFinance(periods, TENANT_A_ID);

        expect(financeA.recebido).toBe(10_000);
        expect(financeA.saldo).toBe(8_000); // recebido(10.000) - despesaPaga(2.000)
        // Nunca a soma cross-tenant.
        expect(financeA.recebido).not.toBe(60_000);
        expect(financeA.saldo).not.toBe(38_000); // 60.000 - 22.000, se tivesse vazado
      });

      it("Tenant B mostra EXATAMENTE seus próprios valores, nunca o do Tenant A", async () => {
        const periods = dashboardPeriods(NOW);
        const financeB = await computeDashboardFinance(periods, TENANT_B_ID);

        expect(financeB.recebido).toBe(50_000);
        expect(financeB.saldo).toBe(30_000); // recebido(50.000) - despesaPaga(20.000)
        expect(financeB.recebido).not.toBe(60_000);
      });
    });

    describe("Rentabilidade (getProfitabilitySummary)", () => {
      const range = resolveRentabilidadePeriod({
        kind: "custom",
        from: PERIOD_FROM,
        to: PERIOD_TO,
      });

      it("Tenant A: receita 10.000, despesas 2.000, resultado 8.000 — zero contaminação do Tenant B", async () => {
        const summaryA = await getProfitabilitySummary(range, {}, TENANT_A_ID);

        expect(summaryA.receita).toBe(10_000);
        expect(summaryA.despesas).toBe(2_000);
        expect(summaryA.resultado).toBe(8_000);
        expect(summaryA.receita).not.toBe(60_000);
        expect(summaryA.despesas).not.toBe(22_000);
      });

      it("Tenant B: receita 50.000, despesas 20.000, resultado 30.000 — zero contaminação do Tenant A", async () => {
        const summaryB = await getProfitabilitySummary(range, {}, TENANT_B_ID);

        expect(summaryB.receita).toBe(50_000);
        expect(summaryB.despesas).toBe(20_000);
        expect(summaryB.resultado).toBe(30_000);
      });

      it("CROSS TENANT AGGREGATE: os dois summaries nunca se somam num terceiro valor combinado", async () => {
        const [summaryA, summaryB] = await Promise.all([
          getProfitabilitySummary(range, {}, TENANT_A_ID),
          getProfitabilitySummary(range, {}, TENANT_B_ID),
        ]);
        expect(summaryA.receita + summaryB.receita).toBe(60_000); // soma matemática existe...
        expect(summaryA.receita).not.toBe(summaryA.receita + summaryB.receita); // ...mas nunca aparece dentro do resultado de A
        expect(summaryB.receita).not.toBe(summaryA.receita + summaryB.receita);
      });
    });

    describe("Drilldown consistency (Etapa 15) — SUM(drilldown) === KPI do card", () => {
      const range = resolveRentabilidadePeriod({
        kind: "custom",
        from: PERIOD_FROM,
        to: PERIOD_TO,
      });

      it("SUM(getClientProfitability.receita) do Tenant A === getProfitabilitySummary.receita do Tenant A", async () => {
        const [summaryA, clientsA] = await Promise.all([
          getProfitabilitySummary(range, {}, TENANT_A_ID),
          getClientProfitability(range, {}, TENANT_A_ID),
        ]);
        const drilldownTotal = clientsA.reduce((s, c) => s + c.receita, 0);

        expect(drilldownTotal).toBe(summaryA.receita);
        expect(drilldownTotal).toBe(10_000);
      });

      it("drilldown do Tenant A não contém nenhuma linha do cliente do Tenant B", async () => {
        const clientsA = await getClientProfitability(range, {}, TENANT_A_ID);
        expect(clientsA.some((c) => c.clientId === clientB.id)).toBe(false);
      });
    });

    describe("Filtros combinados (Etapa 16) — tenant permanece obrigatório mesmo com outros filtros", () => {
      const range = resolveRentabilidadePeriod({
        kind: "custom",
        from: PERIOD_FROM,
        to: PERIOD_TO,
      });

      it("filtro por clientId do Tenant B não vaza dado ao consultar como Tenant A", async () => {
        const summaryA = await getProfitabilitySummary(
          range,
          { clientId: clientB.id },
          TENANT_A_ID,
        );
        // clientId de outro tenant simplesmente não casa com nenhuma linha
        // do Tenant A — resultado zerado, nunca os dados do Tenant B.
        expect(summaryA.receita).toBe(0);
        expect(summaryA.despesas).toBe(0);
      });

      it("filtro por clientId do próprio tenant funciona normalmente junto com o tenant", async () => {
        const summaryA = await getProfitabilitySummary(
          range,
          { clientId: clientA.id },
          TENANT_A_ID,
        );
        expect(summaryA.receita).toBe(10_000);
      });
    });
  },
);
