import { describe, expect, it } from "vitest";
import { categoriaDoPost } from "./blogCategories";

describe("categoriaDoPost", () => {
  it("Direito de Família tem filtro próprio (não cai em Direitos Das Mulheres)", () => {
    expect(categoriaDoPost("Direito de Família")).toBe("direito-familia");
    expect(categoriaDoPost("direito de familia")).toBe("direito-familia");
    expect(categoriaDoPost("Direitos Das Mulheres")).toBe("direitos-mulheres");
  });

  it("reconhece nomes antigos e cai em Atendimento quando desconhecida", () => {
    expect(categoriaDoPost("Direito do Trabalho")).toBe("direitos-trabalhador");
    expect(categoriaDoPost("Direitos Do Trabalhador")).toBe(
      "direitos-trabalhador",
    );
    expect(categoriaDoPost("Crimes E Defesa")).toBe("crimes-defesa");
    expect(categoriaDoPost("Qualquer coisa")).toBe("atendimento-juridico");
  });
});
