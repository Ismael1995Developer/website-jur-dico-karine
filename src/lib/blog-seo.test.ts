import { describe, expect, it } from "vitest";
import {
  DESCRICAO_MAX,
  DESCRICAO_MIN,
  TITULO_MAX,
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

  it("título longo fica sem sufixo e cortado em palavra inteira", () => {
    const longo =
      "Trabalhar no feriado de 7 de Setembro: quais são os direitos do trabalhador e como calcular o pagamento";
    const r = tituloSeoPost(longo);
    expect(r.length).toBeLessThanOrEqual(TITULO_MAX);
    expect(r.endsWith("…")).toBe(true);
    expect(r).not.toContain("| Dra.");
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
