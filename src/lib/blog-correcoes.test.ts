import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  removerH1Duplicado,
  removerPrecos,
  subtitulosParaH2,
} from "./blog-correcoes";

const seed = JSON.parse(readFileSync("prisma/seed-posts.json", "utf-8")) as {
  slug: string;
  title: string;
  content: string;
}[];
const atendimento = seed.find((p) => p.slug === "atendimento-juridico-online")!;

describe("removerPrecos (post de atendimento online)", () => {
  const r = removerPrecos(atendimento.content);

  it("tira valores, descontos e a seção Custo-Benefício", () => {
    expect(r.conteudo).not.toMatch(/R\$/);
    expect(r.conteudo).not.toMatch(/Até 25%/);
    expect(r.conteudo).not.toMatch(/Custo-Benefício/);
    expect(r.conteudo).not.toMatch(/A partir de/);
    expect(r.mudancas.length).toBeGreaterThan(0);
  });

  it("preserva o resto do artigo", () => {
    expect(r.conteudo).toMatch(/## Tendências Futuras/);
    expect(r.conteudo).toMatch(/Maior Acessibilidade/);
  });

  it("não muda texto sem preço", () => {
    const texto = "## Título\n\nTexto comum sobre direitos.";
    expect(removerPrecos(texto)).toEqual({ conteudo: texto, mudancas: [] });
  });
});

describe("removerH1Duplicado (posts de janeiro/2024)", () => {
  it.each(seed.map((p) => [p.slug, p] as const))(
    "%s fica sem # no corpo",
    (_slug, post) => {
      const r = removerH1Duplicado(post.content, post.title);
      expect(r.conteudo).not.toMatch(/^# /m);
      expect(r.mudancas[0]).toMatch(/removido título repetido/);
    },
  );

  it("rebaixa outros # e <h1> para nível 2", () => {
    const r = removerH1Duplicado("Intro\n\n# Outro\n\n<h1>X</h1>", "Título");
    expect(r.conteudo).toBe("Intro\n\n## Outro\n\n<h2>X</h2>");
  });
});

describe("subtitulosParaH2 (posts de setembro/2026)", () => {
  it("converte subtítulo solto em ## e mantém parágrafos", () => {
    const texto = [
      "O assédio eleitoral é uma prática proibida pela legislação.",
      "O que é assédio eleitoral?",
      "É quando o empregador tenta influenciar o voto dos empregados por meio de ameaça ou promessa de vantagem.",
      "**Como denunciar**",
      "A denúncia pode ser feita ao Ministério Público do Trabalho, inclusive de forma anônima.",
    ].join("\n\n");
    const r = subtitulosParaH2(texto);
    expect(r.conteudo).toContain("## O que é assédio eleitoral?");
    expect(r.conteudo).toContain("## Como denunciar");
    expect(r.conteudo).toContain(
      "O assédio eleitoral é uma prática proibida pela legislação.",
    );
    expect(r.mudancas).toHaveLength(2);
  });

  it("trata <p> em HTML e ignora listas e frases com ponto final", () => {
    const r = subtitulosParaH2(
      "<p><strong>Quem tem direito</strong></p>\n\nTrabalhadores que prestam serviço no feriado têm direito ao pagamento em dobro ou folga compensatória.\n\n- item de lista\n\nFrase curta.\n\nOutro parágrafo bem mais longo que a frase anterior.",
    );
    expect(r.conteudo).toContain("## Quem tem direito");
    expect(r.conteudo).toContain("- item de lista");
    expect(r.conteudo).toContain("Frase curta.");
    expect(r.mudancas).toHaveLength(1);
  });
});
