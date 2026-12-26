/**
 * Eventos do GA4 do site público.
 *
 * Regras:
 * - Nada é enviado em rotas internas (painel, login, APIs): os números do GA4
 *   refletem só o site público.
 * - Nada é enviado sem consentimento de cookies de analytics.
 * - Todo evento leva `location` (onde o clique aconteceu) e `page_path`.
 *
 * Os cliques são capturados por um único listener delegado no documento
 * (ver `iniciarRastreioDeCliques`), então os componentes não precisam chamar
 * nada: basta o link apontar para o destino certo. Para dar um `location`
 * explícito, use o atributo `data-track-location` no link ou num ancestral.
 */

import { temConsentimentoAnalytics } from "@/lib/consentimento";

/** Prefixos de rotas que nunca entram no GA4 nem no Clarity. */
export const ROTAS_INTERNAS = [
  "/painel",
  "/login",
  "/acesso-site",
  "/gestao-site",
  "/api",
] as const;

export function isRotaInterna(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return ROTAS_INTERNAS.some(
    (prefixo) => pathname === prefixo || pathname.startsWith(`${prefixo}/`),
  );
}

export type EventoGA =
  | "whatsapp_click"
  | "schedule_click"
  | "contact_form_submit"
  | "booking_form_submit"
  | "blog_post_click"
  | "service_card_click";

export type ParametrosEvento = {
  location: string;
} & Record<string, string | number | undefined>;

/** Envia um evento ao GA4, respeitando consentimento e rotas internas. */
export function trackEvent(evento: EventoGA, params: ParametrosEvento): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") {
    return;
  }
  const pagePath = window.location.pathname;
  if (isRotaInterna(pagePath) || !temConsentimentoAnalytics()) return;

  window.gtag("event", evento, { ...params, page_path: pagePath });
}

/* ------------------------- Classificação de cliques ------------------------- */

const WHATSAPP_RE =
  /(^|\/\/)(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\b|^whatsapp:/i;

export interface CliqueClassificado {
  evento: EventoGA;
  extras: Record<string, string>;
}

/**
 * Decide qual evento um clique num link representa. Função pura: recebe o
 * `href` do link, a origem do site e se o link está num card de serviço.
 */
export function classificarLink(
  href: string,
  origemDoSite: string,
  opcoes: { emCardDeServico?: boolean } = {},
): CliqueClassificado | null {
  const valor = href.trim();
  if (!valor || valor.startsWith("#") || valor.startsWith("mailto:")) {
    return null;
  }

  if (WHATSAPP_RE.test(valor)) return { evento: "whatsapp_click", extras: {} };

  let url: URL;
  try {
    url = new URL(valor, origemDoSite);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origemDoSite).origin) return null;

  const caminho = url.pathname.replace(/\/+$/, "") || "/";

  if (caminho === "/agendamento" || caminho.startsWith("/agendamento/")) {
    return { evento: "schedule_click", extras: {} };
  }

  const post = /^\/blog\/([^/]+)$/.exec(caminho);
  if (post) {
    return {
      evento: "blog_post_click",
      extras: { post_slug: decodeURIComponent(post[1]) },
    };
  }

  if (opcoes.emCardDeServico && caminho.startsWith("/servicos")) {
    return { evento: "service_card_click", extras: { service_path: caminho } };
  }

  return null;
}

/** Área da página de onde o clique saiu, quando não há `data-track-location`. */
export function inferirLocal(contexto: {
  explicito?: string | null;
  emHeader?: boolean;
  emFooter?: boolean;
  emMenuMobile?: boolean;
  pathname: string;
}): string {
  if (contexto.explicito) return contexto.explicito;
  if (contexto.emMenuMobile) return "mobile_menu";
  if (contexto.emHeader) return "header";
  if (contexto.emFooter) return "footer";

  const p = contexto.pathname;
  if (p === "/") return "home";
  if (p.startsWith("/atuacao/")) return "city_page";
  if (p.startsWith("/blog/")) return "blog_post";
  if (p === "/blog") return "blog";
  if (p.startsWith("/contato")) return "contact_page";
  if (p.startsWith("/servicos")) return "service_page";
  if (p.startsWith("/quem-somos")) return "about_page";
  return "page";
}

/**
 * Liga o listener delegado de cliques. Devolve a função que o desliga.
 * Só chame no navegador, depois do consentimento.
 */
export function iniciarRastreioDeCliques(): () => void {
  const aoClicar = (event: MouseEvent) => {
    const alvo = event.target;
    if (!(alvo instanceof Element)) return;
    const link = alvo.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;

    const classificado = classificarLink(
      link.getAttribute("href") ?? "",
      window.location.origin,
      { emCardDeServico: Boolean(link.closest('[data-track="service-card"]')) },
    );
    if (!classificado) return;

    const location = inferirLocal({
      explicito:
        link.closest<HTMLElement>("[data-track-location]")?.dataset
          .trackLocation ?? null,
      emHeader: Boolean(link.closest("header")),
      emFooter: Boolean(link.closest("footer")),
      emMenuMobile: Boolean(link.closest('[aria-label="Menu de navegação"]')),
      pathname: window.location.pathname,
    });

    trackEvent(classificado.evento, {
      location,
      link_text: (link.textContent ?? "").trim().slice(0, 100),
      ...classificado.extras,
    });
  };

  document.addEventListener("click", aoClicar, { capture: true });
  return () =>
    document.removeEventListener("click", aoClicar, { capture: true });
}
