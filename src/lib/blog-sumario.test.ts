import { describe, expect, it } from "vitest";
import { extrairSumario, idDoTitulo, textoDoTitulo } from "./blog-sumario";

describe("extrairSumario", () => {
  it("pega os subtítulos de nível 2, sem marcação e sem os de nível 3", () => {
    const md = [
      "Introdução.",
      "## O que é o **Bolsa Família**?",
      "### Objetivos",
      "Texto.",
      "# Quem tem direito",
      "## Como [pedir](https://gov.br)",
    ].join("\n");

    expect(extrairSumario(md)).toEqual([
      { id: "o-que-e-o-bolsa-familia", texto: "O que é o Bolsa Família?" },
      { id: "quem-tem-direito", texto: "Quem tem direito" },
      { id: "como-pedir", texto: "Como pedir" },
    ]);
  });

  it("ignora títulos dentro de blocos de código e repete ids com sufixo", () => {
    const md = ["## Prazo", "```", "## não é título", "```", "## Prazo"].join(
      "\n",
    );
    expect(extrairSumario(md).map((i) => i.id)).toEqual(["prazo", "prazo-2"]);
  });

  it("id e texto ficam estáveis para o <h2> renderizado", () => {
    expect(textoDoTitulo("**Rescisão** e _verbas_")).toBe("Rescisão e verbas");
    expect(idDoTitulo("Rescisão e verbas")).toBe("rescisao-e-verbas");
  });
});
