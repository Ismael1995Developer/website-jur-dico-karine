import { describe, expect, it } from "vitest";
import { classifyPublication } from "./classify";
import fixture from "@/lib/sij/__fixtures__/cases-sample.json";

const TRT_HEADER =
  "PODER JUDICIÁRIO JUSTIÇA DO TRABALHO TRIBUNAL REGIONAL DO TRABALHO DA 4ª REGIÃO INTIMAÇÃO Fica V. Sa. intimado/citado para tomar ciência do";

describe("classifyPublication", () => {
  it("fixture do SIJ (amostra sintética da Fase 0)", () => {
    const got = fixture.cases.map((c) =>
      classifyPublication({
        tipoComunicacao: c.tipoComunicacao,
        tipoDocumento: c.tipoDocumento,
        text: c.texto,
      }),
    );
    expect(got).toEqual([
      "AUDIENCIA",
      "ACORDO",
      "SIGILOSO",
      "DISTRIBUICAO",
      "ALVARA",
      "ATO_ORDINATORIO",
    ]);
  });

  it.each([
    [`${TRT_HEADER} Despacho. Manifeste-se a parte autora.`, "INTIMACAO"],
    [
      `${TRT_HEADER} Sentença. Julgo parcialmente procedente o pedido.`,
      "SENTENCA",
    ],
    [`${TRT_HEADER} Acórdão da 2ª Turma.`, "ACORDAO"],
    [
      `${TRT_HEADER} Despacho. Laudo pericial juntado; manifestem-se.`,
      "PERICIA",
    ],
    [`${TRT_HEADER} Despacho. Arquivem-se os autos.`, "ARQUIVAMENTO"],
    [
      `${TRT_HEADER} Despacho. Recebo o recurso ordinário interposto pela reclamada; às contrarrazões.`,
      "RECURSO",
    ],
    [
      `${TRT_HEADER} Despacho. Apresentem as partes os cálculos de liquidação no prazo de 8 dias.`,
      "LIQUIDACAO",
    ],
    [
      `${TRT_HEADER} Despacho. Redesignada a audiência para 02/02/2027.`,
      "AUDIENCIA",
    ],
  ])("frase específica decide (cabeçalho padrão não): %#", (text, expected) => {
    expect(
      classifyPublication({
        tipoComunicacao: "Intimação",
        tipoDocumento: "Notificação",
        text,
      }),
    ).toBe(expected);
  });

  it("homologação de acordo ganha de sentença", () => {
    expect(
      classifyPublication({
        tipoComunicacao: "Intimação",
        tipoDocumento: "Notificação",
        text: "ciência da sentença: homologo os termos do acordo",
      }),
    ).toBe("ACORDO");
  });

  it("sem sinal nenhum: OUTRA", () => {
    expect(
      classifyPublication({ tipoComunicacao: "Edital", text: "Texto livre." }),
    ).toBe("OUTRA");
  });
});
