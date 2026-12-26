import { describe, expect, it } from "vitest";
import {
  DESCRICAO_MAX,
  DESCRICAO_MIN,
  TITULO_CORTE,
  cortarEmPalavra,
  descricaoSeoPost,
  tituloSeoPost,
} from "./blog-seo";

describe("tituloSeoPost", () => {
  it("usa o sufixo curto quando cabe em 60 caracteres", () => {
    expect(tituloSeoPost("Assédio eleitoral no trabalho")).toBe(
      "Assédio eleitoral no trabalho | Dra. Karine Paulino",
    );
  });

  it("título de 70 caracteres fica inteiro, sem sufixo e sem reticências", () => {
    const titulo =
      "Trabalhar no feriado de 7 de Setembro dá direito a pagamento em dobro?";
    expect(tituloSeoPost(titulo)).toBe(titulo);
  });

  it("só corta (em palavra inteira) quando passa de 80 caracteres", () => {
    const longo =
      "Trabalhar no feriado de 7 de Setembro: quais são os direitos do trabalhador e como calcular o pagamento";
    const r = tituloSeoPost(longo);
    expect(r.length).toBeLessThanOrEqual(TITULO_CORTE);
    expect(r.endsWith("…")).toBe(true);
    expect(r).not.toContain("| Dra.");
    expect(longo.startsWith(r.slice(0, -1))).toBe(true);
  });
});

describe("descricaoSeoPost", () => {
  it("corta resumos longos em até 155 caracteres", () => {
    const r = descricaoSeoPost("palavra ".repeat(60));
    expect(r.length).toBeLessThanOrEqual(DESCRICAO_MAX);
  });

  it("completa resumos curtos com a assinatura quando cabe", () => {
    const resumo =
      "Entenda o que é assédio eleitoral, como identificar a prática no ambiente de trabalho e quais medidas tomar.";
    const r = descricaoSeoPost(resumo);
    expect(r.length).toBeGreaterThanOrEqual(DESCRICAO_MIN);
    expect(r.length).toBeLessThanOrEqual(DESCRICAO_MAX);
    expect(r).toContain("OAB/RS 137.760");
  });

  it("resumo de até 160 caracteres fica inteiro", () => {
    const resumo = "a".repeat(158) + ".";
    expect(descricaoSeoPost(resumo)).toBe(resumo);
  });

  it("resumo longo termina na última frase completa, sem reticências", () => {
    const resumo =
      "Trabalhar no feriado pode gerar direito ao pagamento em dobro ou à concessão de folga compensatória, conforme a convenção coletiva. Entenda as regras da CLT e como conferir o holerite.";
    const r = descricaoSeoPost(resumo);
    expect(r).toBe(
      "Trabalhar no feriado pode gerar direito ao pagamento em dobro ou à concessão de folga compensatória, conforme a convenção coletiva.",
    );
  });

  it("sem frase completa na faixa, corta em palavra com reticências", () => {
    const resumo =
      "Trabalhar no feriado pode gerar direito ao pagamento em dobro ou à concessão de folga compensatória, dependendo da forma de compensação e das regras da convenção coletiva da categoria";
    const r = descricaoSeoPost(resumo);
    expect(r.length).toBeLessThanOrEqual(DESCRICAO_MAX);
    expect(r.endsWith("…")).toBe(true);
  });

  it("mantém resumos que já estão na faixa", () => {
    const ok = "a".repeat(140);
    expect(descricaoSeoPost(ok)).toBe(ok);
  });
});

describe("casos reais do seed", () => {
  it("título de 63 caracteres fica inteiro, sem sufixo", () => {
    expect(
      tituloSeoPost(
        "Direito Trabalhista: Guia Básico para Empregados e Empregadores",
      ),
    ).toBe("Direito Trabalhista: Guia Básico para Empregados e Empregadores");
  });

  it("corte não termina em palavra de ligação", () => {
    const r = cortarEmPalavra(
      "Direito Trabalhista: Guia Básico para Empregados e Empregadores Rurais",
      60,
    );
    expect(r).toBe("Direito Trabalhista: Guia Básico para Empregados…");
  });

  it("resumo de 131 caracteres ganha assinatura curta e entra na faixa", () => {
    const resumo =
      "Conheça os principais direitos trabalhistas garantidos pela CLT e saiba como protegê-los no ambiente de trabalho de forma eficaz.";
    const r = descricaoSeoPost(resumo);
    expect(r.length).toBeGreaterThanOrEqual(DESCRICAO_MIN);
    expect(r.length).toBeLessThanOrEqual(DESCRICAO_MAX);
  });
});

describe("cortarEmPalavra", () => {
  it("não corta texto curto", () => {
    expect(cortarEmPalavra("texto curto", 60)).toBe("texto curto");
  });
});
