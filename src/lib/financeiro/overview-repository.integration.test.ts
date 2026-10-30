/**
 * F4A — Visão Geral do Financeiro contra PostgreSQL REAL (WORKFLOW_DB_TEST_URL,
 * banco descartável já migrado; sem a variável a suíte é pulada). Roda com
 * TZ=UTC, como produção. "Hoje" fixo: 20/10/2026, meio-dia de SP.
 *
 * O `prisma` GLOBAL também aponta para o banco descartável: os agregados que
 * JÁ existiam (`computeSummary`, `computeExecutiveFinance`) servem de oráculo
 * — a Visão Geral não pode divergir deles (nenhuma semântica nova).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.WORKFLOW_DB_TEST_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

import { PrismaClient } from "@prisma/client";
import { computeExecutiveFinance } from "@/lib/dashboard/executive-repository";
import { resolveDashboardPeriod } from "@/lib/dashboard/period";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  dbUrl,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import { computeSummary } from "./finance-repository";
import {
  PARTNER_OUTSTANDING_UNAVAILABLE,
  type FinanceOverview,
} from "./overview";
import { getFinanceOverview } from "./overview-repository";
import { createFinancialRecurrence } from "./recurrence/repository";
import { createRecurrenceSchema } from "./recurrence/validation";

const NOW = new Date("2026-10-20T15:00:00.000Z");
const OCT = { from: "2026-10-01", to: "2026-10-31" };
const noon = (day: string) => new Date(`${day}T15:00:00.000Z`);
/** Semeadura/limpeza do cenário: muitos inserts — com a suíte inteira
 * disputando o banco, passa do limite padrão de 10 s dos hooks (e um hook
 * estourado continua rodando por trás da limpeza). */
const HOOK_TIMEOUT = 120_000;

describe.skipIf(!isLocalDb)(
  "F4A — Visão Geral do Financeiro (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const db: PrismaClient = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenantIds: string[] = [];
    let userId = 0;

    const overview = (
      tenantId: string,
      period: { from: string; to: string } = OCT,
      client: PrismaClient = db,
    ) => getFinanceOverview(client, { tenantId, ...period }, { now: NOW });

    async function office(label: string) {
      const tenant = await db.tenant.create({
        data: {
          slug: `f4a-${label}-${randomUUID().slice(0, 8)}`,
          name: `F4A ${label} ${suffix}`,
        },
      });
      tenantIds.push(tenant.id);
      await db.tenantMembership.create({
        data: { tenantId: tenant.id, userId },
      });
      return tenant.id;
    }

    /** Lançamento com datas date-only explícitas ("YYYY-MM-DD" = meio-dia de
     * SP, ou um `Date` para testar as outras convenções gravadas). */
    function entry(
      tenantId: string,
      data: {
        type: "receita" | "despesa";
        amount: number;
        due: string | Date;
        paid?: string | Date;
        paidAmount?: number;
        category?: string | null;
        canceled?: boolean;
        partnerLawyerId?: number;
        clientId?: number;
        processId?: number;
      },
    ) {
      const asDate = (value: string | Date) =>
        typeof value === "string" ? noon(value) : value;
      return db.financialEntry.create({
        data: {
          tenantId,
          type: data.type,
          description: `${data.type} F4A`,
          amount: data.amount,
          dueDate: asDate(data.due),
          paidAt: data.paid ? asDate(data.paid) : null,
          paidAmount: data.paidAmount ?? null,
          category: data.category === undefined ? "outros" : data.category,
          canceledAt: data.canceled ? noon("2026-10-19") : null,
          partnerLawyerId: data.partnerLawyerId ?? null,
          clientId: data.clientId ?? null,
          processId: data.processId ?? null,
        },
      });
    }

    /** Parcela de acordo: `amount` bruto + honorários/sucumbência do escritório. */
    async function agreementInstallment(
      tenantId: string,
      refs: { clientId: number; processId: number },
      data: {
        amount: number;
        fee: number;
        succumbency: number;
        due: string;
        paid?: string;
      },
    ) {
      const agreement = await db.agreement.create({
        data: {
          tenantId,
          agreementNumber: `ACD-F4A-${randomUUID().slice(0, 8)}`,
          type: "receita",
          clientId: refs.clientId,
          processId: refs.processId,
        },
      });
      const financial = await entry(tenantId, {
        type: "receita",
        amount: data.amount,
        due: data.due,
        paid: data.paid,
        paidAmount: data.paid ? data.amount : undefined,
        category: "honorarios_contratuais",
        clientId: refs.clientId,
        processId: refs.processId,
      });
      await db.agreementInstallment.create({
        data: {
          agreementId: agreement.id,
          financialEntryId: financial.id,
          installmentNumber: 1,
          baseAmount: data.amount,
          feeAmount: data.fee,
          succumbencyFeeAmount: data.succumbency,
        },
      });
      return financial;
    }

    async function clientWithProcess(tenantId: string, label: string) {
      const client = await db.client.create({
        data: { tenantId, name: `Cliente ${label} ${suffix}` },
      });
      const process = await db.process.create({
        data: { tenantId, clientId: client.id, area: "civil" },
      });
      return { clientId: client.id, processId: process.id };
    }

    async function partner(
      tenantId: string,
      processId: number,
      name: string,
      participation:
        | { participationType: "fixo"; fixedAmount: number }
        | {
            participationType:
              | "percentual_ambos"
              | "percentual_contratual"
              | "percentual_sucumbencia";
            percentage: number;
          },
    ) {
      const lawyer = await db.lawyer.create({
        data: { tenantId, name: `${name} ${suffix}` },
      });
      const relation = await db.processPartnerLawyer.create({
        data: {
          processId,
          lawyerId: lawyer.id,
          participationType: participation.participationType,
          percentage:
            "percentage" in participation ? participation.percentage : null,
          fixedAmount:
            "fixedAmount" in participation ? participation.fixedAmount : null,
        },
      });
      return { lawyerId: lawyer.id, participationId: relation.id };
    }

    /* ------------------------------ cenário base ----------------------------- */
    let tenantA = "";
    let tenantB = "";
    let tenantEmpty = "";
    let ana = { lawyerId: 0, participationId: 0 };
    let bruno = { lawyerId: 0, participationId: 0 };
    let carla = { lawyerId: 0, participationId: 0 };
    let a: FinanceOverview;

    beforeAll(async () => {
      const user = await db.user.create({
        data: {
          name: `F4A ${suffix}`,
          email: `f4a-${suffix}@f4a.local`,
          passwordHash: "x",
        },
      });
      userId = user.id;

      /* ---------- tenant A ---------- */
      tenantA = await office("a");
      const p1 = await clientWithProcess(tenantA, "A1");
      const p2 = await clientWithProcess(tenantA, "A2");
      ana = await partner(tenantA, p1.processId, "Ana Parceira", {
        participationType: "percentual_ambos",
        percentage: 20,
      });
      bruno = await partner(tenantA, p1.processId, "Bruno Fixo", {
        participationType: "fixo",
        fixedAmount: 1000,
      });
      carla = await partner(tenantA, p2.processId, "Carla Sem Movimento", {
        participationType: "percentual_contratual",
        percentage: 10,
      });

      // Receitas
      await entry(tenantA, {
        type: "receita", // R1 avulsa paga no mês
        amount: 1000.1,
        due: "2026-10-05",
        paid: "2026-10-05",
        category: "honorarios_contratuais",
        clientId: p1.clientId,
      });
      // R2 acordo: 5.000 brutos; escritório 1.500 + 500; cliente 3.500;
      // Ana (20% ambos) 400 → escritório líquido 1.600
      await agreementInstallment(tenantA, p1, {
        amount: 5000,
        fee: 1500,
        succumbency: 500,
        due: "2026-10-10",
        paid: "2026-10-12",
      });
      await entry(tenantA, {
        type: "receita", // R3 pendente (vence 25/10)
        amount: 800,
        due: "2026-10-25",
      });
      await entry(tenantA, {
        type: "receita", // R4 vencida (15/10 < hoje 20/10)
        amount: 300.2,
        due: "2026-10-15",
      });
      await entry(tenantA, {
        type: "receita", // R5 vence em agosto, paga em setembro
        amount: 200,
        due: "2026-08-31",
        paid: "2026-09-05",
      });
      await entry(tenantA, {
        type: "receita", // R6 legado "pago e cancelado": fora de tudo
        amount: 9999,
        due: "2026-10-11",
        paid: "2026-10-11",
        canceled: true,
      });
      await entry(tenantA, {
        type: "receita", // R7 manual no processo com parceiro: sem dedução
        amount: 1000,
        due: "2026-10-15",
        paid: "2026-10-15",
        clientId: p1.clientId,
        processId: p1.processId,
      });

      // Despesas
      await entry(tenantA, {
        type: "despesa", // D1 paga com valor diferente (280 de 300)
        amount: 300,
        paidAmount: 280,
        due: "2026-10-03",
        paid: "2026-10-03",
        category: "aluguel",
      });
      await entry(tenantA, {
        type: "despesa", // D2 pendente
        amount: 150,
        due: "2026-10-28",
        category: "softwares_sistemas",
      });
      await entry(tenantA, {
        type: "despesa", // D3 vencida
        amount: 99.9,
        due: "2026-10-02",
      });
      // D4 recorrente materializada (out, nov, dez) — outubro pago
      const rule = await createFinancialRecurrence(
        db,
        {
          tenantId: tenantA,
          actorId: userId,
          data: createRecurrenceSchema.parse({
            description: "OpenAI",
            amount: 100,
            category: "softwares_sistemas",
            frequency: "MONTHLY",
            startDate: "2026-10-05",
          }),
        },
        { now: noon("2026-10-01") },
      );
      await db.financialEntry.updateMany({
        where: { recurrenceId: rule.id, recurrencePeriod: "2026-10" },
        data: { paidAt: noon("2026-10-06") },
      });
      await entry(tenantA, {
        type: "despesa", // D5 legado sem categoria
        amount: 50,
        due: "2026-10-08",
        paid: "2026-10-08",
        category: null,
      });
      await entry(tenantA, {
        type: "despesa", // D5b categoria vazia (= sem categoria)
        amount: 30,
        due: "2026-10-08",
        paid: "2026-10-08",
        category: "",
      });
      await entry(tenantA, {
        type: "despesa", // D6 paga e cancelada: fora
        amount: 777,
        due: "2026-10-09",
        paid: "2026-10-09",
        category: "aluguel",
        canceled: true,
      });
      await entry(tenantA, {
        type: "despesa", // D7 repasse PERCENTUAL pago (já saiu da receita)
        amount: 400,
        due: "2026-10-14",
        paid: "2026-10-14",
        partnerLawyerId: ana.participationId,
      });
      await entry(tenantA, {
        type: "despesa", // D8 repasse FIXO pago (despesa normal)
        amount: 250,
        due: "2026-10-16",
        paid: "2026-10-16",
        partnerLawyerId: bruno.participationId,
      });
      await entry(tenantA, {
        type: "despesa", // D9 repasse fixo pendente
        amount: 750,
        due: "2026-10-30",
        partnerLawyerId: bruno.participationId,
      });
      await entry(tenantA, {
        type: "despesa", // D10 repasse percentual pendente (novembro)
        amount: 100,
        due: "2026-11-15",
        partnerLawyerId: ana.participationId,
      });
      await entry(tenantA, {
        type: "despesa", // D11 setembro (período anterior)
        amount: 120,
        due: "2026-09-20",
        paid: "2026-09-20",
        category: "aluguel",
      });

      /* ---------- tenant B (isolamento) ---------- */
      tenantB = await office("b");
      const pb = await clientWithProcess(tenantB, "B");
      await partner(tenantB, pb.processId, "Beatriz Parceira B", {
        participationType: "percentual_contratual",
        percentage: 30,
      });
      await agreementInstallment(tenantB, pb, {
        amount: 2000,
        fee: 1000,
        succumbency: 0,
        due: "2026-10-10",
        paid: "2026-10-10",
      });
      await entry(tenantB, {
        type: "despesa",
        amount: 500,
        due: "2026-10-10",
        paid: "2026-10-10",
        category: "aluguel",
      });
      await entry(tenantB, { type: "receita", amount: 700, due: "2026-10-01" });

      tenantEmpty = await office("vazio");
      a = await overview(tenantA);
    }, HOOK_TIMEOUT);

    afterAll(async () => {
      const inTenants = { tenantId: { in: tenantIds } };
      await db.agreementInstallment.deleteMany({
        where: { agreement: inTenants },
      });
      await db.agreement.deleteMany({ where: inTenants });
      await db.financialEntry.deleteMany({ where: inTenants });
      await db.financialRecurrence.deleteMany({ where: inTenants });
      await db.processPartnerLawyer.deleteMany({
        where: { process: inTenants },
      });
      await db.process.deleteMany({ where: inTenants });
      await db.lawyer.deleteMany({ where: inTenants });
      await db.client.deleteMany({ where: inTenants });
      await db.auditLog.deleteMany({ where: inTenants });
      await db.tenantMembership.deleteMany({ where: inTenants });
      await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      if (userId) await db.user.delete({ where: { id: userId } });
      await db.$disconnect();
    }, HOOK_TIMEOUT);

    /* --------------------------------- cards --------------------------------- */

    it("1/2/3. realizado (paidAt): receita líquida do escritório, despesa e resultado do período", () => {
      // 1.000,10 (R1) + 1.600 (R2 líquida) + 1.000 (R7 manual)
      expect(a.realized).toEqual({
        basis: "paidAt",
        revenue: 3600.1,
        // Composição do card: 1.000,10 (R1) + 2.000 (R2 bruto do escritório)
        // + 1.000 (R7); parte do parceiro em R2: 400 → 3.600,10 líquido.
        grossRevenue: 4000.1,
        partnerShare: 400,
        // 280 (D1 valor pago) + 100 (recorrente) + 50 + 30 (sem categoria)
        // + 250 (repasse fixo); repasse percentual e cancelada fora
        expenses: 710,
        result: 2890.1,
      });
    });

    it("4. vencido em agosto e pago em setembro: realizado em setembro, não em outubro", async () => {
      const sep = await overview(tenantA, {
        from: "2026-09-01",
        to: "2026-09-30",
      });
      expect(sep.realized).toMatchObject({ revenue: 200, expenses: 120 });
      expect(a.realized.revenue).toBe(3600.1); // R5 não está em outubro
    });

    it("5/6/7/8. carteira de hoje: a receber, vencido a receber, a pagar, vencido a pagar", () => {
      expect(a.portfolio).toEqual({
        asOf: "2026-10-20",
        receivable: 1100.2, // R3 800 + R4 300,20
        overdueReceivable: 300.2, // R4 (vence hoje não conta)
        // D1 saldo 20 (300 − 280 pagos) + D2 150 + D3 99,90 + recorrente
        // nov/dez 200 + repasses 750 + 100
        payable: 1319.9,
        // D1 (venceu 03/10, saldo 20) + D3 99,90
        overduePayable: 119.9,
      });
    });

    it("9. resultado acumulado registrado até o fim do período (não é saldo bancário)", () => {
      expect(a.accumulated).toEqual({
        asOf: "2026-10-31",
        revenue: 3800.1,
        expenses: 830,
        openingBalance: null,
        registeredResult: 2970.1,
      });
      expect(a).not.toHaveProperty("saldoEmCaixa");
      expect(a).not.toHaveProperty("saldoBancario");
    });

    it("10. cancelado fica fora de realizado, previsto, carteira, categoria e fluxo", () => {
      expect(a.realized.revenue).not.toBeGreaterThan(3600.1);
      expect(a.forecast.revenue).toBe(4700.3); // sem os 9.999 de R6
      expect(
        a.expensesByCategory.find((c) => c.category === "aluguel")?.amount,
      ).toBe(280); // sem os 777 de D6
      expect(a.cashFlow.find((p) => p.month === "2026-10")?.revenue).toBe(
        3600.1,
      );
    });

    it("oráculo: bate com o resumo do Financeiro e com o Dashboard (nenhuma semântica nova)", async () => {
      const all = await computeSummary(tenantA);
      expect(a.portfolio.receivable).toBeCloseTo(all.aReceber, 2);
      expect(a.portfolio.payable).toBeCloseTo(all.aPagar, 2);
      expect(a.accumulated.registeredResult).toBeCloseTo(all.saldo, 2);
      const october = await computeSummary(
        tenantA,
        undefined,
        OCT.from,
        OCT.to,
      );
      expect(a.forecast.revenue).toBeCloseTo(october.periodo.previsto, 2);
      expect(a.forecast.expenses).toBeCloseTo(october.periodo.despesas, 2);
      const executive = await computeExecutiveFinance(
        resolveDashboardPeriod({ kind: "month", year: 2026, month: 10 }, NOW),
        tenantA,
      );
      expect(a.realized.revenue).toBeCloseTo(executive.receita, 2);
      expect(a.realized.expenses).toBeCloseTo(executive.despesas, 2);
    });

    /* ---------------------------- receita do escritório ---------------------------- */

    it("honorário + sucumbência entram; parte do cliente fica fora; parceiro percentual deduzido UMA vez", () => {
      // R2: 5.000 brutos → 1.500 + 500 do escritório; 3.500 do cliente nunca
      // somam; 400 de Ana saem da receita e o repasse D7 (400) NÃO volta
      // como despesa.
      const r2Net = 1600;
      expect(a.realized.revenue).toBe(1000.1 + r2Net + 1000);
      expect(a.realized.expenses).toBe(710);
      expect(a.expensesByOrigin).toContainEqual({
        origin: "REPASSE_PARCEIRO",
        amount: 250, // só o fixo; o percentual (400) já saiu da receita
      });
      const anaItem = a.partners.items.find((p) => p.lawyerId === ana.lawyerId);
      expect(anaItem?.shareOnRealizedRevenue).toBe(400);
      expect(anaItem?.payoutsPaid).toBe(400);
    });

    it("repasse FIXO segue a regra atual: despesa normal, sem 'apurado'", () => {
      const brunoItem = a.partners.items.find(
        (p) => p.lawyerId === bruno.lawyerId,
      );
      expect(brunoItem).toEqual({
        lawyerId: bruno.lawyerId,
        name: `Bruno Fixo ${suffix}`,
        shareOnRealizedRevenue: 0,
        payoutsPaid: 250,
        payoutsOpen: 750,
        hasFixedParticipation: true,
        fixedAgreedTotal: 1000,
      });
    });

    it("21. receita MANUAL em processo com parceiro: entra inteira e não gera apurado (comportamento atual)", () => {
      // R7 (1.000, processo de Ana) não sofre dedução; o apurado de Ana é só
      // o da parcela de acordo (400). Documentado, não corrigido na F4A.
      expect(
        a.partners.items.find((p) => p.lawyerId === ana.lawyerId)
          ?.shareOnRealizedRevenue,
      ).toBe(400);
    });

    /* -------------------------------- previsto -------------------------------- */

    it("previsto (dueDate) × realizado (paidAt) no período", () => {
      expect(a.forecast).toEqual({
        basis: "dueDate",
        // R1 1.000,10 + R2 1.600 + R3 800 + R4 300,20 + R7 1.000
        revenue: 4700.3,
        // D1 300 (devido; 280 pagos, 20 em aberto) + D2 150 + D3 99,90 +
        // recorrente 100 + 50 + 30 + fixos 250 + 750
        expenses: 1729.9,
      });
      expect(a.forecastVsRealized).toEqual({
        revenue: { forecast: 4700.3, realized: 3600.1 },
        expenses: { forecast: 1729.9, realized: 710 },
        months: [
          {
            month: "2026-10",
            revenue: { forecast: 4700.3, realized: 3600.1 },
            expenses: { forecast: 1729.9, realized: 710 },
          },
        ],
      });
    });

    it("40. vence 31/08 e é pago 05/09: previsto em agosto, realizado em setembro", async () => {
      const aug = await overview(tenantA, {
        from: "2026-08-01",
        to: "2026-08-31",
      });
      const sep = await overview(tenantA, {
        from: "2026-09-01",
        to: "2026-09-30",
      });
      expect(aug.forecastVsRealized.revenue).toEqual({
        forecast: 200,
        realized: 0,
      });
      expect(sep.forecastVsRealized.revenue).toEqual({
        forecast: 0,
        realized: 200,
      });
      // pendente (R3/R4): só previsto; pago no mesmo mês (R1): os dois;
      // cancelado (R6): nenhum — conferidos nos totais de outubro acima.
    });

    it("trimestre: previsto × realizado mês a mês", async () => {
      const q = await overview(tenantA, {
        from: "2026-08-01",
        to: "2026-10-31",
      });
      expect(q.forecastVsRealized.months.map((m) => m.month)).toEqual([
        "2026-08",
        "2026-09",
        "2026-10",
      ]);
      expect(q.forecastVsRealized.months[0].revenue).toEqual({
        forecast: 200,
        realized: 0,
      });
      expect(q.forecastVsRealized.months[1].revenue).toEqual({
        forecast: 0,
        realized: 200,
      });
      expect(q.previousPeriod).toMatchObject({
        from: "2026-05-01",
        to: "2026-07-31",
      });
    });

    /* ---------------------------------- fluxo ---------------------------------- */

    it("fluxo de 12 meses (paidAt): cronológico, YYYY-MM, meses vazios com zero", () => {
      expect(a.cashFlow).toHaveLength(12);
      expect(a.cashFlow[0].month).toBe("2025-11");
      expect(a.cashFlow[11].month).toBe("2026-10");
      const months = a.cashFlow.map((p) => p.month);
      expect([...months].sort()).toEqual(months);
      expect(a.cashFlow.find((p) => p.month === "2026-09")).toEqual({
        month: "2026-09",
        revenue: 200,
        expenses: 120,
        result: 80,
      });
      expect(a.cashFlow[11]).toEqual({
        month: "2026-10",
        revenue: 3600.1,
        expenses: 710,
        result: 2890.1,
      });
      expect(
        a.cashFlow
          .filter((p) => !["2026-09", "2026-10"].includes(p.month))
          .every((p) => p.revenue === 0 && p.expenses === 0 && p.result === 0),
      ).toBe(true);
    });

    /* -------------------------------- categorias ------------------------------- */

    it("despesas realizadas por categoria: ordem, total, %, sem categoria, recorrente na categoria normal", () => {
      expect(a.expensesByCategory).toEqual([
        {
          category: "aluguel",
          label: "Aluguel",
          amount: 280,
          percentage: 39.44,
        },
        { category: "outros", label: "Outros", amount: 250, percentage: 35.21 },
        {
          category: "softwares_sistemas", // a recorrente entra aqui
          label: expect.any(String),
          amount: 100,
          percentage: 14.08,
        },
        {
          category: null,
          label: "Sem categoria",
          amount: 80, // nulo (50) + vazio (30)
          percentage: 11.27,
        },
      ]);
      const total = a.expensesByCategory.reduce(
        (sum, c) => Math.round(sum * 100 + c.amount * 100) / 100,
        0,
      );
      expect(total).toBe(a.realized.expenses);
    });

    it("origem derivada das despesas realizadas", () => {
      expect(a.expensesByOrigin).toEqual([
        { origin: "PARCELA_ACORDO", amount: 0 },
        { origin: "REPASSE_PARCEIRO", amount: 250 },
        { origin: "RECORRENTE", amount: 100 },
        { origin: "AVULSA", amount: 360 },
      ]);
    });

    /* -------------------------------- parceiros -------------------------------- */

    it("parceiros: apurado, repassado, repasse pendente, sem movimento", () => {
      expect(a.partners.items.map((p) => p.lawyerId)).toEqual([
        ana.lawyerId,
        bruno.lawyerId,
        carla.lawyerId,
      ]);
      expect(a.partners.items[0]).toEqual({
        lawyerId: ana.lawyerId,
        name: `Ana Parceira ${suffix}`,
        shareOnRealizedRevenue: 400,
        payoutsPaid: 400,
        payoutsOpen: 100,
        hasFixedParticipation: false,
        fixedAgreedTotal: 0,
      });
      expect(a.partners.items[2]).toMatchObject({
        lawyerId: carla.lawyerId,
        shareOnRealizedRevenue: 0,
        payoutsPaid: 0,
        payoutsOpen: 0,
      });
    });

    it("19. 'a repassar' NÃO é devolvido: apurado e repassado não são comparáveis", () => {
      expect(a.partners.outstanding).toEqual({
        available: false,
        reasons: PARTNER_OUTSTANDING_UNAVAILABLE,
      });
      for (const item of a.partners.items) {
        expect(item).not.toHaveProperty("outstanding");
        expect(item).not.toHaveProperty("toPay");
      }
      // Contraexemplo concreto: apurado - repassado de Bruno daria -250 (o
      // fixo não tem apurado), e o repasse de Ana em outubro não diz a qual
      // parcela/período se refere.
      const brunoItem = a.partners.items.find(
        (p) => p.lawyerId === bruno.lawyerId,
      )!;
      expect(brunoItem.shareOnRealizedRevenue - brunoItem.payoutsPaid).toBe(
        -250,
      );
    });

    /* --------------------------- comparação e tenant --------------------------- */

    it("26. mês → mês anterior com variações; personalizado sem meses inteiros → null", async () => {
      expect(a.previousPeriod).toMatchObject({
        from: "2026-09-01",
        to: "2026-09-30",
        revenue: 200,
        expenses: 120,
        result: 80,
      });
      expect(a.previousPeriod?.changes.revenue).toEqual({
        absolute: 3400.1,
        percent: 1700.05,
      });
      expect(a.previousPeriod?.changes.expenses.absolute).toBe(590);
      expect(a.previousPeriod?.changes.result.absolute).toBe(2810.1);
      const custom = await overview(tenantA, {
        from: "2026-10-05",
        to: "2026-10-20",
      });
      expect(custom.previousPeriod).toBeNull();
    });

    it("31. tenant B não entra no A e vice-versa", async () => {
      const b = await overview(tenantB);
      expect(b.realized).toMatchObject({ revenue: 700, expenses: 500 });
      expect(b.portfolio.receivable).toBe(700);
      expect(b.partners.items).toHaveLength(1);
      expect(b.partners.items[0]).toMatchObject({
        shareOnRealizedRevenue: 300,
      });
      const lawyersA = new Set(a.partners.items.map((p) => p.lawyerId));
      expect(lawyersA.has(b.partners.items[0].lawyerId)).toBe(false);
      // A segue exatamente igual com B no banco
      expect((await overview(tenantA)).realized).toEqual(a.realized);
    });

    it("33. tenant sem lançamentos: zeros e listas vazias, nada de NaN", async () => {
      const empty = await overview(tenantEmpty);
      expect(empty.realized).toEqual({
        basis: "paidAt",
        revenue: 0,
        grossRevenue: 0,
        partnerShare: 0,
        expenses: 0,
        result: 0,
      });
      expect(empty.previousPeriod?.changes.revenue).toEqual({
        absolute: 0,
        percent: null,
      });
      expect(empty.portfolio).toMatchObject({
        receivable: 0,
        overdueReceivable: 0,
        payable: 0,
        overduePayable: 0,
      });
      expect(empty.accumulated.registeredResult).toBe(0);
      expect(empty.cashFlow).toHaveLength(12);
      expect(empty.expensesByCategory).toEqual([]);
      expect(empty.partners.items).toEqual([]);
      expect(JSON.stringify(empty)).not.toMatch(/NaN|Infinity/);
    });

    /* ------------------------------ fuso / limites ----------------------------- */

    it("41/25. TZ=UTC: limites 30/09 × 01/10 em todas as convenções gravadas", async () => {
      expect(process.env.TZ).toBe("UTC");
      const tz = await office("fuso");
      const paid = async (amount: number, paidAt: Date) =>
        entry(tz, { type: "receita", amount, due: paidAt, paid: paidAt });
      // pagos no DIA 30/09 (15:00Z meio-dia SP, 03:00Z meia-noite SP, 00:00Z legado)
      await paid(1, new Date("2026-09-30T15:00:00Z"));
      await paid(2, new Date("2026-09-30T03:00:00Z"));
      await paid(4, new Date("2026-09-30T00:00:00Z"));
      // pagos no DIA 01/10 — o legado 00:00Z é 30/09 21:00 em SP e mesmo assim
      // é outubro: a coluna é date-only (dia informado), não instante.
      await paid(8, new Date("2026-10-01T00:00:00Z"));
      await paid(16, new Date("2026-10-01T03:00:00Z"));
      await paid(32, new Date("2026-10-01T15:00:00Z"));
      await paid(64, new Date("2026-10-31T15:00:00Z"));
      await paid(128, new Date("2026-11-01T00:00:00Z"));
      // vencimentos (previsto) nas mesmas convenções
      const due = (amount: number, dueDate: Date) =>
        entry(tz, { type: "despesa", amount, due: dueDate });
      await due(10, new Date("2026-10-01T00:00:00Z"));
      await due(20, new Date("2026-10-01T03:00:00Z"));
      await due(40, new Date("2026-10-01T15:00:00Z"));
      await due(100, new Date("2026-10-31T00:00:00Z"));
      await due(1, new Date("2026-09-30T15:00:00Z"));
      await due(1000, new Date("2026-11-01T00:00:00Z"));

      const sep = await overview(tz, { from: "2026-09-01", to: "2026-09-30" });
      const oct = await overview(tz);
      expect(sep.realized.revenue).toBe(7);
      expect(oct.realized.revenue).toBe(120);
      expect(oct.cashFlow.find((p) => p.month === "2026-09")?.revenue).toBe(7);
      expect(oct.forecast.expenses).toBe(170);
      expect(sep.forecast.expenses).toBe(1);
      expect(oct.forecast.revenue).toBe(120); // vencimentos = pagamentos acima
    });

    /* ------------------------------- dívida técnica ----------------------------- */

    it("20. percentual do parceiro não é snapshotado: alterar o cadastro muda o histórico (dívida documentada)", async () => {
      await db.processPartnerLawyer.update({
        where: { id: ana.participationId },
        data: { percentage: 50 },
      });
      try {
        const changed = await overview(tenantA);
        // R2: 2.000 - 50% = 1.000 (antes 1.600) — outubro "mudou" sem nenhum
        // lançamento novo. A Visão Geral reutiliza a semântica atual.
        expect(changed.realized.revenue).toBe(1000.1 + 1000 + 1000);
        expect(
          changed.partners.items.find((p) => p.lawyerId === ana.lawyerId)
            ?.shareOnRealizedRevenue,
        ).toBe(1000);
      } finally {
        await db.processPartnerLawyer.update({
          where: { id: ana.participationId },
          data: { percentage: 20 },
        });
      }
    });

    /* -------------------------------- desempenho -------------------------------- */

    it("30. número de consultas constante: não cresce com parceiros/categorias/lançamentos", async () => {
      let queries = 0;
      const counting = new PrismaClient({
        datasources: { db: { url: dbUrl } },
        log: [{ emit: "event", level: "query" }],
      });
      counting.$on("query", () => {
        queries += 1;
      });
      const perf = await office("perf");
      const refs = await clientWithProcess(perf, "perf");
      async function grow(count: number, label: string) {
        for (let i = 0; i < count; i += 1) {
          const p = await partner(perf, refs.processId, `Perf ${label}${i}`, {
            participationType: "percentual_contratual",
            percentage: 5,
          });
          await agreementInstallment(perf, refs, {
            amount: 1000,
            fee: 500,
            succumbency: 0,
            due: "2026-10-10",
            paid: "2026-10-10",
          });
          await entry(perf, {
            type: "despesa",
            amount: 10,
            due: "2026-10-11",
            paid: "2026-10-11",
            category: `cat_${label}${i}`,
            partnerLawyerId: p.participationId,
          });
          await entry(perf, {
            type: "despesa",
            amount: 10,
            due: "2026-10-12",
            paid: "2026-10-12",
            category: `cat_${label}${i}`,
          });
          await entry(perf, {
            type: "despesa",
            amount: 10,
            due: "2026-10-25",
            partnerLawyerId: p.participationId,
          });
          await entry(perf, { type: "receita", amount: 10, due: "2026-10-25" });
        }
      }
      try {
        await grow(2, "a");
        // A primeira leitura do client conta uma consulta a mais (plano do
        // Prisma). O que a trava mede é o volume: mais parceiros e
        // lançamentos não podem aumentar as consultas.
        await overview(perf, OCT, counting);
        queries = 0;
        await overview(perf, OCT, counting);
        const small = queries;
        await grow(6, "b");
        queries = 0;
        const big = await overview(perf, OCT, counting);
        expect(queries).toBeLessThanOrEqual(small);
        expect(big.partners.items).toHaveLength(8);
        expect(big.expensesByCategory).toHaveLength(8);
        // 8 findMany + saldo inicial + carga em lote das relações.
        expect(small).toBeGreaterThan(8);
        expect(small).toBeLessThanOrEqual(25);
      } finally {
        await counting.$disconnect();
      }
    });
  },
);
