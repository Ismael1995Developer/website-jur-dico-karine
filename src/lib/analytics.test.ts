import { describe, expect, it } from "vitest";
import { classificarLink, inferirLocal, isRotaInterna } from "./analytics";

const SITE = "https://karinepaulinoadvocacia.com.br";

describe("isRotaInterna", () => {
  it("painel, login, acesso do site e APIs ficam fora do GA4", () => {
    for (const p of [
      "/painel",
      "/painel/posts",
      "/login",
      "/acesso-site",
      "/api/contact",
    ]) {
      expect(isRotaInterna(p)).toBe(true);
    }
  });

  it("páginas públicas entram (inclusive as que só começam parecido)", () => {
    for (const p of ["/", "/blog", "/painelzinho", "/loginho", "/contato"]) {
      expect(isRotaInterna(p)).toBe(false);
    }
    expect(isRotaInterna(null)).toBe(false);
  });
});

describe("classificarLink", () => {
  it("WhatsApp", () => {
    expect(
      classificarLink("https://wa.me/5554992143922?text=Ol%C3%A1", SITE)
        ?.evento,
    ).toBe("whatsapp_click");
    expect(
      classificarLink("https://api.whatsapp.com/send?phone=55", SITE)?.evento,
    ).toBe("whatsapp_click");
  });

  it("agendamento (relativo ou absoluto do próprio site)", () => {
    expect(classificarLink("/agendamento", SITE)?.evento).toBe(
      "schedule_click",
    );
    expect(classificarLink(`${SITE}/agendamento/`, SITE)?.evento).toBe(
      "schedule_click",
    );
  });

  it("post do blog leva o slug; a lista /blog não conta", () => {
    expect(classificarLink("/blog/assedio-eleitoral", SITE)).toEqual({
      evento: "blog_post_click",
      extras: { post_slug: "assedio-eleitoral" },
    });
    expect(classificarLink("/blog", SITE)).toBeNull();
  });

  it("card de serviço só quando o link está dentro do card", () => {
    expect(
      classificarLink("/servicos/trabalho", SITE, { emCardDeServico: true }),
    ).toEqual({
      evento: "service_card_click",
      extras: { service_path: "/servicos/trabalho" },
    });
    expect(classificarLink("/servicos/trabalho", SITE)).toBeNull();
  });

  it("ignora âncoras, e-mail e sites externos", () => {
    expect(classificarLink("#topo", SITE)).toBeNull();
    expect(classificarLink("mailto:x@y.com", SITE)).toBeNull();
    expect(classificarLink("https://outro.com/agendamento", SITE)).toBeNull();
  });
});

describe("inferirLocal", () => {
  it("atributo explícito vence; depois menu, header, footer e tipo de página", () => {
    expect(
      inferirLocal({
        explicito: "floating_button",
        emHeader: true,
        pathname: "/",
      }),
    ).toBe("floating_button");
    expect(
      inferirLocal({ emMenuMobile: true, emHeader: true, pathname: "/" }),
    ).toBe("mobile_menu");
    expect(inferirLocal({ emFooter: true, pathname: "/blog/x" })).toBe(
      "footer",
    );
    expect(inferirLocal({ pathname: "/atuacao/farroupilha" })).toBe(
      "city_page",
    );
    expect(inferirLocal({ pathname: "/blog/x" })).toBe("blog_post");
    expect(inferirLocal({ pathname: "/contato" })).toBe("contact_page");
  });
});
