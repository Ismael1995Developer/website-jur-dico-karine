/**
 * F4A — regras puras da Visão Geral do Financeiro (sem banco). TZ=UTC.
 */
import { describe, expect, it } from "vitest";
import {
  UNCATEGORIZED_LABEL,
  cashFlowMonths,
  categoryKey,
  categoryLabel,
  changeOf,
  entryOrigin,
  financeOverviewQuerySchema,
  fromCents,
  groupExpenseCategories,
  monthsBetween,
  percentageOf,
  previousPeriod,
  toCents,
  type CategoryAmount,
} from "./overview";

describe("dinheiro em centavos", () => {
  it("0,10 + 0,20 = 0,30 exato (float daria 0,30000000000000004)", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(fromCents(toCents(0.1) + toCents(0.2))).toBe(0.3);
  });

  it("muitas parcelas com centavos somam exato", () => {
    const values = Array.from({ length: 1000 }, () => 0.01);
    const floatSum = values.reduce((sum, v) => sum + v, 0);
    expect(floatSum).not.toBe(10);
    expect(fromCents(values.reduce((sum, v) => sum + toCents(v), 0))).toBe(10);
    expect(fromCents(toCents(1234567.89) + toCents(0.11))).toBe(1234568);
  });

  it("fração de centavo (participação percentual) arredonda por lançamento", () => {
    expect(toCents(100.01 * 0.3)).toBe(3000); // 30,003 → 30,00
    expect(toCents(0.125)).toBe(13); // meio centavo para cima
  });
});

describe("percentuais e variações sem NaN", () => {
  it("percentageOf: 2 casas; total 0 → 0", () => {
    expect(percentageOf(1, 3)).toBe(33.33);
    expect(percentageOf(0, 0)).toBe(0);
    expect(percentageOf(500, 0)).toBe(0);
  });

  it("changeOf: anterior 0 → percent null (sem base); negativo usa |anterior|", () => {
    expect(changeOf(10_000, 0)).toEqual({ absolute: 100, percent: null });
    expect(changeOf(15_000, 10_000)).toEqual({ absolute: 50, percent: 50 });
    expect(changeOf(-5_000, -10_000)).toEqual({ absolute: 50, percent: 50 });
    expect(changeOf(0, 0)).toEqual({ absolute: 0, percent: null });
  });
});

describe("meses e períodos", () => {
  it("monthsBetween: cronológico, virada de ano, chave técnica YYYY-MM", () => {
    expect(monthsBetween("2026-11", "2027-02")).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(monthsBetween("2026-10", "2026-10")).toEqual(["2026-10"]);
  });

  it("fluxo: 12 meses terminando no mês selecionado; período longo estende", () => {
    const months = cashFlowMonths("2026-10-01", "2026-10-31");
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2025-11");
    expect(months[11]).toBe("2026-10");
    expect(cashFlowMonths("2024-01-01", "2026-10-31")).toHaveLength(34);
  });

  it("período anterior: mês, trimestre, ano e bloco de meses inteiros", () => {
    expect(previousPeriod("2026-10-01", "2026-10-31")).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
    expect(previousPeriod("2026-03-01", "2026-03-31")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
    expect(previousPeriod("2026-07-01", "2026-09-30")).toEqual({
      from: "2026-04-01",
      to: "2026-06-30",
    });
    expect(previousPeriod("2026-01-01", "2026-12-31")).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
    });
    expect(previousPeriod("2027-01-01", "2027-02-28")).toEqual({
      from: "2026-11-01",
      to: "2026-12-31",
    });
  });

  it("intervalo personalizado com dias soltos: sem comparação (null)", () => {
    expect(previousPeriod("2026-10-05", "2026-10-31")).toBeNull();
    expect(previousPeriod("2026-10-01", "2026-10-30")).toBeNull();
  });
});

describe("contrato de período (mesmo do Financeiro: from/to AAAA-MM-DD)", () => {
  const parse = (query: Record<string, unknown>) =>
    financeOverviewQuerySchema.safeParse(query);

  it("aceita mês, trimestre e ano", () => {
    expect(parse({ from: "2026-10-01", to: "2026-10-31" }).success).toBe(true);
    expect(parse({ from: "2026-01-01", to: "2026-12-31" }).success).toBe(true);
  });

  it.each<[Record<string, unknown>, string]>([
    [{}, "ausentes"],
    [{ from: "2026-10-01" }, "sem fim"],
    [{ from: "01/10/2026", to: "31/10/2026" }, "DD/MM/AAAA"],
    [{ from: "2026-02-30", to: "2026-03-31" }, "data inexistente"],
    [{ from: "2026-10-31", to: "2026-10-01" }, "início depois do fim"],
    [{ from: "2010-01-01", to: "2026-12-31" }, "mais de 10 anos"],
  ])("recusa %o (%s)", (query, _reason) => {
    expect(parse(query).success).toBe(false);
  });
});

describe("origem derivada do lançamento", () => {
  const base = { partnerLawyerId: null, recurrenceId: null };
  it("acordo > repasse > recorrente > avulsa", () => {
    expect(entryOrigin({ ...base, agreementInstallment: { id: 1 } })).toBe(
      "PARCELA_ACORDO",
    );
    expect(entryOrigin({ ...base, partnerLawyerId: 3 })).toBe(
      "REPASSE_PARCEIRO",
    );
    expect(entryOrigin({ ...base, recurrenceId: 9 })).toBe("RECORRENTE");
    expect(entryOrigin({ ...base, agreementInstallment: null })).toBe("AVULSA");
  });
});

describe("categorias", () => {
  it("vazia/nula/espaços → 'Sem categoria'; chave conhecida → rótulo; desconhecida → a própria", () => {
    expect(categoryKey(null)).toBeNull();
    expect(categoryKey("")).toBeNull();
    expect(categoryKey("   ")).toBeNull();
    expect(categoryKey("aluguel")).toBe("aluguel");
    expect(categoryLabel(null)).toBe(UNCATEGORIZED_LABEL);
    expect(categoryLabel("aluguel")).toBe("Aluguel");
    expect(categoryLabel("categoria_legada")).toBe("categoria_legada");
  });

  const item = (category: string, amount: number): CategoryAmount => ({
    category,
    label: category,
    amount,
    percentage: 0,
  });

  it("até 8 categorias: sem 'Outras'", () => {
    const items = [item("a", 10), item("b", 5)];
    expect(groupExpenseCategories(items)).toEqual({ top: items, others: null });
  });

  it("top 8 + 'Outras' somando o resto em centavos", () => {
    const items = [
      ...Array.from({ length: 8 }, (_, i) => item(`c${i}`, 100 - i)),
      item("x", 0.1),
      item("y", 0.2),
    ];
    const grouped = groupExpenseCategories(items);
    expect(grouped.top.map((i) => i.category)).toEqual(
      items.slice(0, 8).map((i) => i.category),
    );
    expect(grouped.others).toEqual({
      amount: 0.3,
      percentage: percentageOf(30, 77_230),
      categories: 2,
    });
  });
});
