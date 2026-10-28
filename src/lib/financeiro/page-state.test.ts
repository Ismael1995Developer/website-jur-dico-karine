import { describe, expect, it } from "vitest";
import {
  entryDetailHref,
  financeListHref,
  portfolioListHref,
  parseFinancePageState,
  serializeFinancePageState,
} from "./page-state";

const NOW = new Date("2026-10-28T15:00:00.000Z");
const parse = (search: string) => parseFinancePageState(search, NOW);

describe("estado da página do Financeiro na URL", () => {
  it("sem parâmetros: visão geral do mês atual", () => {
    const state = parse("");
    expect(state.tab).toBe("visao-geral");
    expect(state.period).toMatchObject({
      kind: "month",
      year: 2026,
      month: 10,
    });
    expect(state.page).toBe(1);
  });

  it("mês, trimestre e ano", () => {
    expect(parse("periodo=2026-09").period).toMatchObject({
      kind: "month",
      month: 9,
    });
    expect(parse("periodo=2026-T4").period).toMatchObject({
      kind: "quarter",
      quarter: 4,
    });
    expect(parse("periodo=2025").period).toMatchObject({
      kind: "year",
      year: 2025,
    });
  });

  it("personalizado (de/ate) e o formato antigo (from/to)", () => {
    expect(parse("de=2026-10-01&ate=2026-10-15").period).toMatchObject({
      kind: "custom",
      from: "2026-10-01",
      to: "2026-10-15",
    });
    expect(parse("from=2026-10-01&to=2026-10-31").period.kind).toBe("custom");
  });

  it("todo o período (carteira inteira) sobrevive à ida e volta", () => {
    const state = parse("periodo=tudo&aba=lancamentos");
    expect(state.period).toMatchObject({ kind: "custom", from: "", to: "" });
    expect(serializeFinancePageState(state)).toBe(
      "aba=lancamentos&periodo=tudo",
    );
    expect(portfolioListHref("receita", "vencido")).toBe(
      "/painel/financeiro?aba=lancamentos&periodo=tudo&type=receita&status=vencido",
    );
  });

  it("valores inválidos caem no padrão, nunca quebram a tela", () => {
    const state = parse(
      "aba=xyz&periodo=2026-13&type=hack&status=x&pagina=-3&de=31/10/2026",
    );
    expect(state.tab).toBe("visao-geral");
    expect(state.type).toBe("");
    expect(state.status).toBe("");
    expect(state.page).toBe(1);
    expect(state.period).toMatchObject({ kind: "custom", from: "" });
  });

  it("link antigo do Dashboard (?type&status) abre a aba de lançamentos", () => {
    const state = parse("type=receita&status=aberto");
    expect(state).toMatchObject({
      tab: "lancamentos",
      type: "receita",
      status: "aberto",
    });
  });

  it("ida e volta: serializar e reler dá o mesmo estado", () => {
    const query =
      "aba=lancamentos&periodo=2026-T3&type=despesa&status=vencido&q=aluguel&pagina=3";
    const state = parse(query);
    expect(serializeFinancePageState(state)).toBe(query);
    expect(parse(serializeFinancePageState(state))).toEqual(state);
  });
});

describe("voltar do detalhe preserva a lista, sem redirecionamento aberto", () => {
  it("leva a query da lista e a reescreve só com chaves conhecidas", () => {
    const href = entryDetailHref(42, "aba=lancamentos&periodo=2026-09");
    expect(href).toBe(
      "/painel/financeiro/42?voltar=aba%3Dlancamentos%26periodo%3D2026-09",
    );
    const voltar = new URL(`http://x${href}`).searchParams.get("voltar");
    expect(financeListHref(voltar)).toBe(
      "/painel/financeiro?aba=lancamentos&periodo=2026-09",
    );
  });

  it("destino externo ou lixo nunca sai do Financeiro", () => {
    expect(financeListHref("//evil.com")).toMatch(/^\/painel\/financeiro\?/);
    expect(financeListHref("https://evil.com/?a=1")).toMatch(
      /^\/painel\/financeiro\?/,
    );
    expect(financeListHref(null)).toBe("/painel/financeiro");
  });
});
