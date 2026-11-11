import { describe, expect, it } from "vitest";
import { extractProcessValues } from "./values";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

const kinds = (text: string) =>
  extractProcessValues(text).map((v) => [v.kind, v.amount]);

describe("extractProcessValues", () => {
  it("fixture do SIJ: acordo homologado sem as parcelas", () => {
    expect(kinds(fixture.cases[1].texto)).toEqual([["HOMOLOGADO", "20000.00"]]);
  });

  it.each([
    [
      "Atribuo à causa o valor da causa de R$ 85.432,10.",
      [["CAUSA", "85432.10"]],
    ],
    [
      "Julgo procedente e condeno a reclamada ao pagamento de R$ 12.300,00, corrigidos.",
      [["CONDENACAO", "12300.00"]],
    ],
    [
      "Homologo os cálculos de liquidação no importe de R$ 7.890,55.",
      [["LIQUIDADO", "7890.55"]],
    ],
    [
      "A reclamada apresentou proposta de acordo de R$ 5.000,00, não aceita.",
      [["ACORDO", "5000.00"]],
    ],
    [
      "Condeno ao pagamento de R$ 10.000,00, custas de R$ 200,00 e honorários de R$ 1.500,00.",
      [["CONDENACAO", "10000.00"]],
    ],
    ["Depósito recursal de R$ 13.133,46 recolhido.", []],
    // Casos reais do SIJ (anonimizados): honorários sucumbenciais não são a
    // condenação; "importância transacionada" é o acordo homologado.
    [
      "Condeno a parte autora ao pagamento de honorários sucumbenciais, conforme artigo 791-A da CLT, em favor dos procuradores da parte ré, no valor de R$ 2.000,00.",
      [],
    ],
    [
      "Homologo o acordo nos termos da petição. A importância transacionada a título de principal (R$6.000,00) será paga em conta judicial.",
      [["HOMOLOGADO", "6000.00"]],
    ],
    ["Expeça-se alvará de R$ 3.000,00 em favor da parte.", []],
  ])("%s", (text, expected) => {
    expect(kinds(text)).toEqual(expected);
  });

  it("guarda o trecho de origem para conferência", () => {
    const [value] = extractProcessValues(
      "Ante o exposto, condeno a ré ao pagamento de R$ 1.234,56 ao autor.",
    );
    expect(value.excerpt).toContain("R$ 1.234,56");
  });

  it("valor repetido do mesmo tipo entra uma vez", () => {
    expect(
      kinds("Condeno em R$ 2.000,00. Reitero: condeno em R$ 2.000,00."),
    ).toEqual([["CONDENACAO", "2000.00"]]);
  });
});
