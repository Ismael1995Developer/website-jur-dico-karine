/**
 * F4B — chamada da Visão Geral (fetcher falso) e textos de apresentação.
 */
import { describe, expect, it, vi } from "vitest";
import {
  OVERVIEW_MESSAGES,
  loadFinanceOverview,
  overviewRequestUrl,
  type Fetcher,
} from "./overview-client";
import {
  comparisonLabel,
  expenseChange,
  formatShare,
  formatSignedPercent,
  resultChange,
  resultDescription,
  revenueChange,
} from "./overview-presentation";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("overviewRequestUrl", () => {
  it("período completo → URL com from/to; incompleto ou invertido → null (não busca)", () => {
    expect(overviewRequestUrl("2026-10-01", "2026-10-31")).toBe(
      "/api/painel/financeiro/visao-geral?from=2026-10-01&to=2026-10-31",
    );
    expect(overviewRequestUrl("", "2026-10-31")).toBeNull();
    expect(overviewRequestUrl("2026-10-01", "")).toBeNull();
    expect(overviewRequestUrl("2026-10-31", "2026-10-01")).toBeNull();
    expect(overviewRequestUrl("2026-02-30", "2026-03-31")).toBeNull();
  });
});

describe("loadFinanceOverview", () => {
  const url =
    "/api/painel/financeiro/visao-geral?from=2026-10-01&to=2026-10-31";

  it("uma chamada, sem cache; devolve o read model exatamente como veio", async () => {
    const overview = { realized: { revenue: 0.3 }, marker: Symbol.for("x") };
    const fetcher = vi.fn<Fetcher>(async () => json(200, { overview }));
    const result = await loadFinanceOverview(url, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(result).toEqual({
      ok: true,
      overview: { realized: { revenue: 0.3 } },
    });
  });

  it("403/401 → sem permissão", async () => {
    for (const status of [401, 403]) {
      const result = await loadFinanceOverview(url, async () =>
        json(status, { error: "Acesso negado" }),
      );
      expect(result).toEqual({
        ok: false,
        reason: "forbidden",
        message: OVERVIEW_MESSAGES.forbidden,
      });
    }
  });

  it("500 / rede / corpo inesperado → mensagem genérica, nada do servidor vaza", async () => {
    const leaky = json(500, {
      error: "Invalid `prisma.financialEntry.findMany()` at Object.<anonymous>",
    });
    const cases: Fetcher[] = [
      async () => leaky,
      async () => {
        throw new TypeError("Failed to fetch");
      },
      async () => json(200, { unexpected: true }),
    ];
    for (const fetcher of cases) {
      const result = await loadFinanceOverview(url, fetcher);
      expect(result).toEqual({
        ok: false,
        reason: "error",
        message: OVERVIEW_MESSAGES.error,
      });
    }
  });

  it("chamada cancelada (troca de período) não vira erro na tela", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      loadFinanceOverview(
        url,
        async () => {
          throw new DOMException("aborted", "AbortError");
        },
        controller.signal,
      ),
    ).rejects.toThrow();
  });
});

describe("textos da Visão Geral", () => {
  const change = (absolute: number, percent: number | null) => ({
    absolute,
    percent,
  });

  it("percentuais em pt-BR com sinal", () => {
    expect(formatSignedPercent(12.4)).toBe("+12,4%");
    expect(formatSignedPercent(-3)).toBe("−3,0%");
    expect(formatSignedPercent(0)).toBe("0,0%");
    expect(formatSignedPercent(1700.05)).toMatch(/^\+1\.700,[01]%$/);
    expect(formatShare(39.44)).toBe("39,4%");
  });

  it("rótulo do período anterior", () => {
    expect(comparisonLabel("month")).toBe("mês anterior");
    expect(comparisonLabel("quarter")).toBe("trimestre anterior");
    expect(comparisonLabel("year")).toBe("ano anterior");
    expect(comparisonLabel("custom")).toBe("período anterior");
  });

  it("receita sobe/desce; despesa neutra; resultado em R$", () => {
    expect(revenueChange(change(10, 12.4), "mês anterior")).toEqual({
      direction: "up",
      text: "+12,4% vs. mês anterior",
    });
    expect(revenueChange(change(-10, -5), "mês anterior").direction).toBe(
      "down",
    );
    expect(expenseChange(change(10, 8), "mês anterior").text).toBe(
      "+8,0% em relação ao mês anterior",
    );
    expect(resultChange(change(-500, -20), "mês anterior").text).toMatch(
      /^R\$\s500,00 abaixo do mês anterior$/,
    );
    expect(revenueChange(change(0, 0), "mês anterior").text).toBe(
      "Igual ao mês anterior",
    );
  });

  it("resultado em palavras", () => {
    expect(resultDescription(1)).toBe("Receitas maiores que as despesas");
    expect(resultDescription(-1)).toBe("Despesas maiores que as receitas");
    expect(resultDescription(0)).toBe("Receitas iguais às despesas");
  });
});
