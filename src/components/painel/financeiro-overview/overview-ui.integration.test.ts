/**
 * F4B — tela × API × banco: a ROTA REAL (GET /api/painel/financeiro/visao-geral)
 * contra PostgreSQL descartável (WORKFLOW_DB_TEST_URL; sem a variável a suíte
 * é pulada), chamada pelo MESMO cliente da tela, e a marcação renderizada com
 * a resposta. Prova que a tela só apresenta: os números exibidos são os da
 * API, uma chamada por período, 403/500 tratados. TZ=UTC.
 */
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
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

const auth = vi.hoisted(() => ({
  tenantId: "",
  deny: null as null | { status?: number; message: string },
}));
vi.mock("@/lib/tenant/context", () => ({
  requireTenantPermission: vi.fn(async (resource: string, action: string) => {
    if (auth.deny) {
      throw Object.assign(new Error(auth.deny.message), {
        ...(auth.deny.status ? { status: auth.deny.status } : {}),
      });
    }
    if (resource !== "finance" || action !== "VIEW") {
      throw Object.assign(new Error("sem permissão"), { status: 403 });
    }
    return { user: { id: 1 }, tenant: { tenantId: auth.tenantId } };
  }),
}));

import { prisma } from "@/lib/prisma";
import { GET } from "@/app/api/painel/financeiro/visao-geral/route";
import { formatBRL } from "@/lib/financeiro/labels";
import {
  OVERVIEW_MESSAGES,
  loadFinanceOverview,
  overviewRequestUrl,
  type Fetcher,
} from "@/lib/financeiro/overview-client";
import type { FinanceOverview } from "@/lib/financeiro/overview";
import {
  DB_TEST_OPTIONS,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";
import { FinanceOverviewView } from "./FinanceOverviewSection";

const noon = (day: string) => new Date(`${day}T15:00:00.000Z`);
const visible = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ");
const brl = (value: number) => formatBRL(value).replace(/ /g, " ");

describe.skipIf(!isLocalDb)(
  "F4B — Visão Geral: tela = API (rota real + PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const calls: string[] = [];
    /** O `fetch` da tela ligado direto ao handler da rota. */
    const bridge: Fetcher = async (input) => {
      calls.push(input);
      return GET(new NextRequest(`http://localhost${input}`));
    };
    const load = (from: string, to: string) =>
      loadFinanceOverview(overviewRequestUrl(from, to)!, bridge);

    beforeAll(async () => {
      const suffix = randomUUID().slice(0, 8);
      const tenant = await prisma.tenant.create({
        data: { slug: `f4b-ui-${suffix}`, name: `F4B UI ${suffix}` },
      });
      auth.tenantId = tenant.id;
      const base = { tenantId: tenant.id, description: "F4B UI" };
      await prisma.financialEntry.createMany({
        data: [
          {
            ...base,
            type: "receita",
            amount: 1000.1,
            dueDate: noon("2026-10-05"),
            paidAt: noon("2026-10-05"),
            category: "honorarios_contratuais",
          },
          {
            ...base,
            type: "receita",
            amount: 500,
            dueDate: noon("2026-09-10"),
            paidAt: noon("2026-09-10"),
          },
          {
            ...base,
            type: "despesa",
            amount: 0.1,
            dueDate: noon("2026-10-06"),
            paidAt: noon("2026-10-06"),
            category: "aluguel",
          },
          {
            ...base,
            type: "despesa",
            amount: 0.2,
            dueDate: noon("2026-10-07"),
            paidAt: noon("2026-10-07"),
            category: "aluguel",
          },
          {
            ...base,
            type: "despesa",
            amount: 200,
            dueDate: noon("2026-10-25"),
          },
        ],
      });
    }, 60_000);

    afterAll(async () => {
      if (auth.tenantId) {
        await prisma.financialEntry.deleteMany({
          where: { tenantId: auth.tenantId },
        });
        await prisma.tenant.delete({ where: { id: auth.tenantId } });
      }
      await prisma.$disconnect();
    }, 60_000);

    let october: FinanceOverview;

    it("uma chamada por período; a tela mostra exatamente os números da API", async () => {
      calls.length = 0;
      const result = await load("2026-10-01", "2026-10-31");
      expect(calls).toEqual([
        "/api/painel/financeiro/visao-geral?from=2026-10-01&to=2026-10-31",
      ]);
      if (!result.ok) throw new Error(result.message);
      october = result.overview;
      // precisão: 0,10 + 0,20 de despesa = 0,30 exato
      expect(october.realized).toEqual({
        basis: "paidAt",
        revenue: 1000.1,
        grossRevenue: 1000.1, // sem parceiro: bruto = líquido
        partnerShare: 0,
        expenses: 0.3,
        result: 999.8,
      });
      const html = visible(
        renderToStaticMarkup(
          createElement(FinanceOverviewView, {
            overview: october,
            periodKind: "month",
          }),
        ),
      );
      for (const value of [
        october.realized.revenue,
        october.realized.expenses,
        october.realized.result,
        october.accumulated.registeredResult,
        october.portfolio.payable,
        october.forecast.revenue,
        october.forecast.expenses,
      ]) {
        expect(html).toContain(brl(value));
      }
      expect(html).toContain(`Aluguel ${brl(0.3)} · 100,0%`);
      expect(html).toContain(
        `10/2026 ${brl(1000.1)} ${brl(0.3)} ${brl(999.8)}`,
      );
      // variação vem pronta da API (setembro: 500 de receita)
      expect(october.previousPeriod?.revenue).toBe(500);
    });

    it("mudar o período busca o overview do novo período (nova chamada, outros números)", async () => {
      calls.length = 0;
      const september = await load("2026-09-01", "2026-09-30");
      expect(calls).toEqual([
        "/api/painel/financeiro/visao-geral?from=2026-09-01&to=2026-09-30",
      ]);
      expect(september.ok && september.overview.realized.revenue).toBe(500);
      expect(october.realized.revenue).toBe(1000.1);
    });

    it("403 da API → aviso de permissão (a lista do Financeiro segue à parte)", async () => {
      auth.deny = { status: 403, message: "Acesso negado" };
      try {
        expect(await load("2026-10-01", "2026-10-31")).toEqual({
          ok: false,
          reason: "forbidden",
          message: OVERVIEW_MESSAGES.forbidden,
        });
      } finally {
        auth.deny = null;
      }
    });

    it("500 da API → mensagem genérica, sem detalhe interno", async () => {
      auth.deny = { message: "connect ECONNREFUSED prisma://interno" };
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const raw = await GET(
          new NextRequest(
            "http://localhost/api/painel/financeiro/visao-geral?from=2026-10-01&to=2026-10-31",
          ),
        );
        expect(raw.status).toBe(500);
        expect(await raw.text()).not.toMatch(/ECONNREFUSED|prisma/);
        expect(await load("2026-10-01", "2026-10-31")).toEqual({
          ok: false,
          reason: "error",
          message: OVERVIEW_MESSAGES.error,
        });
      } finally {
        auth.deny = null;
        errors.mockRestore();
      }
    });
  },
);
