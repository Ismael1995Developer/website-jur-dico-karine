/**
 * F4B — Visão Geral do Financeiro. O projeto não tem DOM de teste: a marcação
 * é conferida com `renderToStaticMarkup` (mesmo padrão de recorrencias.test.ts)
 * e os estados (erro, carregando, período incompleto) pelo painel puro.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { formatBRL } from "@/lib/financeiro/labels";
import type {
  CategoryAmount,
  FinanceOverview,
} from "@/lib/financeiro/overview";
import { OVERVIEW_MESSAGES } from "@/lib/financeiro/overview-client";
import {
  ACCUMULATED_HINT,
  EMPTY_PERIOD_MESSAGE,
  FORECAST_VS_REALIZED_HINT,
  PARTNER_SHARE_NOTICE,
} from "@/lib/financeiro/overview-presentation";
import {
  FinanceOverviewPanel,
  FinanceOverviewView,
  type OverviewState,
} from "./FinanceOverviewSection";
import { forecastResult } from "./OverviewSummary";
import PanelBreadcrumbs from "@/components/painel/PanelBreadcrumbs";

/** Texto visível (sem tags; NBSP do formatBRL vira espaço comum). */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ");
const brl = (value: number) => formatBRL(value).replace(/ /g, " ");

const months = [
  "2025-11",
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
];

function fixture(overrides: Partial<FinanceOverview> = {}): FinanceOverview {
  return {
    period: { from: "2026-10-01", to: "2026-10-31", today: "2026-10-20" },
    realized: {
      basis: "paidAt",
      grossRevenue: 4500.1,
      partnerShare: 900,
      revenue: 3600.1,
      expenses: 710,
      result: 2890.1,
    },
    previousPeriod: {
      from: "2026-09-01",
      to: "2026-09-30",
      revenue: 3203.29,
      expenses: 657.41,
      result: 2390.1,
      changes: {
        revenue: { absolute: 396.81, percent: 12.4 },
        expenses: { absolute: 52.59, percent: 8 },
        result: { absolute: 500, percent: 20.92 },
      },
    },
    forecast: { basis: "dueDate", revenue: 4700.3, expenses: 1709.9 },
    forecastVsRealized: {
      revenue: { forecast: 4700.3, realized: 3600.1 },
      expenses: { forecast: 1709.9, realized: 710 },
      months: [
        {
          month: "2026-10",
          revenue: { forecast: 4700.3, realized: 3600.1 },
          expenses: { forecast: 1709.9, realized: 710 },
        },
      ],
    },
    portfolio: {
      asOf: "2026-10-20",
      receivable: 1100.2,
      overdueReceivable: 300.2,
      payable: 1299.9,
      overduePayable: 99.9,
    },
    accumulated: {
      asOf: "2026-10-31",
      revenue: 3800.1,
      expenses: 830,
      openingBalance: null,
      registeredResult: 2970.1,
    },
    cashFlow: months.map((month) =>
      month === "2026-10"
        ? { month, revenue: 3600.1, expenses: 710, result: 2890.1 }
        : month === "2026-09"
          ? { month, revenue: 200, expenses: 120, result: 80 }
          : { month, revenue: 0, expenses: 0, result: 0 },
    ),
    expensesByCategory: [
      { category: "aluguel", label: "Aluguel", amount: 280, percentage: 39.44 },
      { category: "outros", label: "Outros", amount: 250, percentage: 35.21 },
      {
        category: "softwares_sistemas",
        label: "Softwares e Sistemas",
        amount: 100,
        percentage: 14.08,
      },
      { category: null, label: "Sem categoria", amount: 80, percentage: 11.27 },
    ],
    expensesByOrigin: [
      { origin: "PARCELA_ACORDO", amount: 0 },
      { origin: "REPASSE_PARCEIRO", amount: 250 },
      { origin: "RECORRENTE", amount: 100 },
      { origin: "AVULSA", amount: 360 },
    ],
    partners: {
      items: [
        {
          lawyerId: 1,
          name: "Ana Parceira",
          shareOnRealizedRevenue: 400,
          payoutsPaid: 400,
          payoutsOpen: 100,
          hasFixedParticipation: false,
          fixedAgreedTotal: 0,
        },
        {
          lawyerId: 2,
          name: "Bruno Fixo",
          shareOnRealizedRevenue: 0,
          payoutsPaid: 250,
          payoutsOpen: 750,
          hasFixedParticipation: true,
          fixedAgreedTotal: 1000,
        },
      ],
      outstanding: { available: false, reasons: [] },
    },
    ...overrides,
  };
}

const render = (overview: FinanceOverview, periodKind = "month" as const) =>
  renderToStaticMarkup(
    createElement(FinanceOverviewView, { overview, periodKind }),
  );

const ZERO = fixture({
  realized: {
    basis: "paidAt",
    grossRevenue: 0,
    partnerShare: 0,
    revenue: 0,
    expenses: 0,
    result: 0,
  },
  previousPeriod: null,
  forecast: { basis: "dueDate", revenue: 0, expenses: 0 },
  forecastVsRealized: {
    revenue: { forecast: 0, realized: 0 },
    expenses: { forecast: 0, realized: 0 },
    months: [
      {
        month: "2026-10",
        revenue: { forecast: 0, realized: 0 },
        expenses: { forecast: 0, realized: 0 },
      },
    ],
  },
  portfolio: {
    asOf: "2026-10-20",
    receivable: 0,
    overdueReceivable: 0,
    payable: 0,
    overduePayable: 0,
  },
  accumulated: {
    asOf: "2026-10-31",
    revenue: 0,
    expenses: 0,
    openingBalance: null,
    registeredResult: 0,
  },
  cashFlow: months.map((month) => ({
    month,
    revenue: 0,
    expenses: 0,
    result: 0,
  })),
  expensesByCategory: [],
  partners: { items: [], outstanding: { available: false, reasons: [] } },
});

describe("cards principais", () => {
  const html = render(fixture());
  const visible = text(html);

  it("1. formatam os valores da API em R$ (sem recalcular)", () => {
    expect(visible).toContain(`Receitas realizadas ${brl(3600.1)}`);
    expect(visible).toContain(`Despesas realizadas ${brl(710)}`);
    expect(visible).toContain(`Resultado do mês (caixa) ${brl(2890.1)}`);
    expect(visible).toContain(`Resultado acumulado registrado ${brl(2970.1)}`);
    expect(visible).not.toMatch(/Lucro|Saldo em caixa|Saldo bancário/);
  });

  it("receita realizada mostra bruto, parte dos parceiros e líquido", () => {
    expect(visible).toContain(`Bruto recebido ${brl(4500.1)}`);
    expect(visible).toContain(`Parte dos parceiros − ${brl(900)}`);
    expect(visible).toContain("Líquido do escritório recebido no período");
  });

  it("2/3/4. resultado positivo, negativo e zero em palavras (não só cor)", () => {
    expect(visible).toContain("Receitas maiores que as despesas");
    const negative = render(
      fixture({
        realized: {
          basis: "paidAt",
          grossRevenue: 0,
          partnerShare: 0,
          revenue: 100,
          expenses: 600,
          result: -500,
        },
      }),
    );
    expect(text(negative)).toContain(brl(-500));
    expect(text(negative)).toContain("Despesas maiores que as receitas");
    expect(negative).toMatch(
      /text-xl font-bold tabular-nums text-rose-700">-?R\$/,
    );
    expect(
      text(
        render(
          fixture({
            realized: {
              basis: "paidAt",
              grossRevenue: 0,
              partnerShare: 0,
              revenue: 50,
              expenses: 50,
              result: 0,
            },
          }),
        ),
      ),
    ).toContain("Receitas iguais às despesas");
  });

  it("5. comparação presente: receita com tendência, despesa neutra, resultado em R$", () => {
    expect(visible).toContain("+12,4% vs. mês anterior");
    expect(visible).toContain("+8,0% em relação ao mês anterior");
    expect(visible).toContain(`${brl(500)} acima do mês anterior`);
    // despesa maior não ganha verde de "benefício"
    const expenseLine = html.slice(
      html.indexOf("Despesas realizadas"),
      html.indexOf("Resultado do mês"),
    );
    expect(expenseLine).not.toContain("emerald");
    expect(expenseLine).toContain("text-gray-600");
  });

  it("rótulo da comparação acompanha o tipo de período", () => {
    expect(text(render(fixture(), "quarter" as never))).toContain(
      "vs. trimestre anterior",
    );
  });

  it("6. sem previousPeriod: nenhuma comparação (nem 0%)", () => {
    const none = text(render(fixture({ previousPeriod: null })));
    expect(none).not.toMatch(/vs\. |em relação ao|acima do|abaixo do|0,0%/);
  });

  it("atual e anterior zerados: comparação omitida; anterior com valor: mostrada", () => {
    const zero = { absolute: 0, percent: null };
    const empty = text(
      render(
        fixture({
          realized: {
            basis: "paidAt",
            grossRevenue: 0,
            partnerShare: 0,
            revenue: 0,
            expenses: 0,
            result: 0,
          },
          previousPeriod: {
            from: "2026-09-01",
            to: "2026-09-30",
            revenue: 0,
            expenses: 0,
            result: 0,
            changes: { revenue: zero, expenses: zero, result: zero },
          },
        }),
      ),
    );
    expect(empty).not.toMatch(/Igual ao|vs\. |em relação ao/);
    const dropped = text(
      render(
        fixture({
          realized: {
            basis: "paidAt",
            grossRevenue: 0,
            partnerShare: 0,
            revenue: 0,
            expenses: 0,
            result: 0,
          },
          previousPeriod: {
            from: "2026-09-01",
            to: "2026-09-30",
            revenue: 200,
            expenses: 0,
            result: 200,
            changes: {
              revenue: { absolute: -200, percent: -100 },
              expenses: zero,
              result: { absolute: -200, percent: -100 },
            },
          },
        }),
      ),
    );
    expect(dropped).toContain("−100,0% vs. mês anterior");
    expect(dropped).toContain(`${brl(200)} abaixo do mês anterior`);
  });

  it("anterior zerado: diferença em R$, nunca % inventado", () => {
    const base = fixture();
    const html2 = render(
      fixture({
        previousPeriod: {
          ...base.previousPeriod!,
          changes: {
            ...base.previousPeriod!.changes,
            revenue: { absolute: 3600.1, percent: null },
          },
        },
      }),
    );
    expect(text(html2)).toContain(`+${brl(3600.1)} vs. mês anterior`);
  });

  it("9. resultado acumulado traz a explicação (não é saldo bancário)", () => {
    expect(visible).toContain(ACCUMULATED_HINT);
    expect(visible).toContain("Até 31/10/2026");
  });
});

describe("carteira", () => {
  const visible = text(render(fixture()));
  it("7. a receber + vencido; 8. a pagar + vencido (posição de hoje)", () => {
    expect(visible).toContain(
      `A receber ${brl(1100.2)} ${brl(300.2)} vencidos`,
    );
    expect(visible).toContain(`A pagar ${brl(1299.9)} ${brl(99.9)} vencidos`);
    expect(visible).toContain("Posição de hoje, 20/10/2026");
  });
});

describe("fluxo de caixa", () => {
  const html = render(fixture());
  const visible = text(html);
  it("10. meses em MM/AAAA (nunca 2026-09, Set/26 ou Sep/26)", () => {
    expect(visible).toContain("de 11/2025 a 10/2026");
    expect(visible).toContain(
      `10/2026 ${brl(3600.1)} ${brl(710)} ${brl(2890.1)}`,
    );
    expect(visible).not.toMatch(/2026-0\d|Set\/26|Sep\/26/);
  });

  it("11. meses sem movimento aparecem com zero", () => {
    expect(visible).toContain(`12/2025 ${brl(0)} ${brl(0)} ${brl(0)}`);
  });

  it("gráfico acessível: role=img com descrição e tabela alternativa", () => {
    expect(html).toMatch(
      /role="img" aria-label="Gráfico de receitas e despesas pagas por mês/,
    );
    expect(html).toContain("Ver dados em tabela");
    expect(html).toMatch(/<th scope="col"[^>]*>Receitas<\/th>/);
  });
});

describe("despesas por categoria", () => {
  it("12/14. categorias com valor e %, incluindo 'Sem categoria'", () => {
    const visible = text(render(fixture()));
    expect(visible).toContain(`Aluguel ${brl(280)} · 39,4%`);
    expect(visible).toContain(`Sem categoria ${brl(80)} · 11,3%`);
  });

  it("13. top 8 + 'Outras' (agrupamento da F4A)", () => {
    const categories: CategoryAmount[] = Array.from({ length: 10 }, (_, i) => ({
      category: `c${i}`,
      label: `Categoria ${i + 1}`,
      amount: 100 - i,
      percentage: 10,
    }));
    const visible = text(render(fixture({ expensesByCategory: categories })));
    expect(visible).toContain("Categoria 8");
    expect(visible).not.toContain("Categoria 9 ");
    expect(visible).toContain(`Outras (2 categorias) ${brl(183)}`);
  });
});

describe("previsto × realizado", () => {
  it("15. previsto e realizado lado a lado, com a explicação dos eixos", () => {
    const visible = text(render(fixture()));
    expect(visible).toContain(FORECAST_VS_REALIZED_HINT);
    expect(visible).toContain(
      `Receitas Previsto ${brl(4700.3)} Realizado ${brl(3600.1)}`,
    );
    expect(visible).toContain(
      `Despesas Previsto ${brl(1709.9)} Realizado ${brl(710)}`,
    );
  });
});

describe("advogados parceiros", () => {
  const html = render(fixture());
  const visible = text(html);

  it("16/17/18. participação apurada, repasses pagos e em aberto separados", () => {
    expect(html).toMatch(/<th scope="col"[^>]*>Participação apurada<\/th>/);
    expect(html).toMatch(/<th scope="col"[^>]*>Repasses pagos<\/th>/);
    expect(html).toMatch(/<th scope="col"[^>]*>Repasses em aberto<\/th>/);
    expect(visible).toContain(
      `Ana Parceira ${brl(400)} ${brl(400)} ${brl(100)}`,
    );
  });

  it("19. NÃO existe 'A repassar' (nem apurado - repassado)", () => {
    expect(visible).not.toMatch(/a repassar/i);
    expect(visible).not.toContain(brl(-250)); // 0 - 250 de Bruno
  });

  it("20. aviso da configuração atual do parceiro", () => {
    expect(visible).toContain(PARTNER_SHARE_NOTICE);
  });

  it("23. participação fixa como observação em texto (não somada ao apurado)", () => {
    expect(visible).toContain(
      `Bruno Fixo Participação fixa contratada: ${brl(1000)} ${brl(0)} ${brl(250)} ${brl(750)}`,
    );
  });
});

describe("estados", () => {
  it("21. vazio: R$ 0,00 nos cards e mensagens amigáveis, sem NaN", () => {
    const html = render(ZERO);
    const visible = text(html);
    expect(visible).toContain(`Receitas realizadas ${brl(0)}`);
    expect(visible).toContain(
      "Não há movimentações financeiras nos meses exibidos.",
    );
    expect(visible).toContain("Nenhuma despesa paga neste período.");
    expect(visible).toContain(EMPTY_PERIOD_MESSAGE);
    expect(visible).toContain(
      "Nenhum advogado parceiro vinculado a processos.",
    );
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    expect(html).not.toContain('role="img"'); // nenhum gráfico vazio
  });

  const panel = (state: OverviewState) =>
    renderToStaticMarkup(
      createElement(FinanceOverviewPanel, {
        state,
        periodKind: "month",
        periodLabel: "Outubro/2026",
        onRetry: () => {},
      }),
    );

  it("22. erro: mensagem contida na seção, com tentar de novo", () => {
    const html = panel({ status: "error", message: OVERVIEW_MESSAGES.error });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(
      "Não foi possível carregar a visão financeira.",
    );
    expect(text(html)).toContain("Tentar novamente");
    expect(html).not.toMatch(/prisma|stack|SELECT/i);
  });

  it("carregando: esqueleto com o desenho final e status para leitor de tela", () => {
    const html = panel({ status: "loading", overview: null });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Carregando visão financeira…");
    expect(html).toContain("animate-pulse");
  });

  it("recarregando: mantém os números anteriores esmaecidos (sem piscar)", () => {
    const html = panel({ status: "loading", overview: fixture() });
    expect(html).toContain("opacity-60");
    expect(html).not.toContain("animate-pulse");
    expect(text(html)).toContain(brl(3600.1));
  });

  it("período personalizado incompleto: orienta, não busca", () => {
    expect(text(panel({ status: "incomplete" }))).toContain(
      OVERVIEW_MESSAGES.incomplete,
    );
  });

  it("título e período da seção", () => {
    const html = panel({ status: "ready", overview: fixture() });
    expect(html).toMatch(/<h2[^>]*>Visão geral financeira<\/h2>/);
    expect(text(html)).toContain("Outubro/2026");
  });
});

/* ------------------ auditoria do Financeiro: layout (Alternativa A) ------------------ */

describe("auditoria — indicadores, composição e acesso aos registros", () => {
  const html = renderToStaticMarkup(
    createElement(FinanceOverviewView, {
      overview: fixture(),
      periodKind: "month",
    }),
  );
  const visible = text(html);

  it("4 indicadores principais: receitas, despesas, resultado realizado e previsto", () => {
    expect(visible).toContain("Receitas realizadas");
    expect(visible).toContain("Despesas realizadas");
    expect(visible).toContain("Resultado do mês (caixa)");
    // Previsto = 4.700,30 a receber − 1.709,90 a pagar (pelo vencimento).
    expect(visible).toContain(`Resultado previsto ${brl(2990.4)}`);
    expect(forecastResult(fixture())).toBe(2990.4);
  });

  it("composição do resultado, sob demanda, com os mesmos números dos cards", () => {
    expect(html).toContain("<details");
    expect(visible).toContain("Como o resultado é calculado");
    expect(visible).toContain(`Honorários recebidos (bruto) ${brl(4500.1)}`);
    expect(visible).toContain(`(−) Parte dos parceiros ${brl(900)}`);
    expect(visible).toContain(
      `(=) Receita líquida do escritório ${brl(3600.1)}`,
    );
    expect(visible).toContain(`(=) Resultado (caixa) ${brl(2890.1)}`);
  });

  it("carteira leva direto aos lançamentos vencidos (sem recorte de mês)", () => {
    expect(html).toContain(
      'href="/painel/financeiro?aba=lancamentos&amp;periodo=tudo&amp;type=receita&amp;status=vencido"',
    );
    expect(html).toContain(
      'href="/painel/financeiro?aba=lancamentos&amp;periodo=tudo&amp;type=despesa&amp;status=vencido"',
    );
    expect(visible).toContain("Resultado acumulado registrado");
  });

  it("sem vencidos, o link vai para a carteira em aberto", () => {
    const calm = renderToStaticMarkup(
      createElement(FinanceOverviewView, {
        overview: fixture({
          portfolio: {
            asOf: "2026-10-20",
            receivable: 500,
            overdueReceivable: 0,
            payable: 0,
            overduePayable: 0,
          },
        }),
        periodKind: "month",
      }),
    );
    expect(text(calm)).toContain("Ver contas a receber");
    expect(text(calm)).toContain("Nada vencido");
  });
});

describe("auditoria — trilha de navegação do painel", () => {
  it("níveis anteriores são links; o atual é marcado com aria-current", () => {
    const html = renderToStaticMarkup(
      createElement(PanelBreadcrumbs, {
        items: [
          { label: "Início", href: "/painel" },
          { label: "Financeiro", href: "/painel/financeiro?periodo=2026-09" },
          { label: "Lançamentos" },
        ],
      }),
    );
    expect(html).toContain('aria-label="Trilha de navegação"');
    expect(html).toContain('href="/painel/financeiro?periodo=2026-09"');
    expect(html).toMatch(/aria-current="page"[^>]*>Lançamentos</);
  });
});
