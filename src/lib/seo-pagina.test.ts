import { describe, expect, it } from "vitest";
import { metadadosDePagina } from "./seo-pagina";
import { SITE_URL } from "@/data/escritorio";

type OG = { url?: string; images?: Array<{ url: string }> };

describe("metadadosDePagina", () => {
  it("usa a URL da própria página no canonical e no og:url", () => {
    const m = metadadosDePagina("/servicos/penal/habeas-corpus", {
      title: "Habeas Corpus",
      description: "Descrição",
    });
    const url = `${SITE_URL}/servicos/penal/habeas-corpus`;
    expect(m.alternates?.canonical).toBe(url);
    expect((m.openGraph as OG).url).toBe(url);
    expect((m.openGraph as OG).images?.[0].url).toMatch(/^https:\/\//);
  });

  it("mantém o openGraph da página, mas nunca deixa trocar a URL", () => {
    const m = metadadosDePagina("/politicas/cookie", {
      title: "Cookies",
      description: "Descrição",
      openGraph: { title: "Título OG", url: `${SITE_URL}/` },
    });
    expect(m.openGraph?.title).toBe("Título OG");
    expect((m.openGraph as OG).url).toBe(`${SITE_URL}/politicas/cookie`);
    expect((m.openGraph as OG).images).toHaveLength(1);
  });

  it("recusa caminho sem barra inicial", () => {
    expect(() =>
      metadadosDePagina("servicos", { title: "x", description: "y" }),
    ).toThrow();
  });
});
