"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { env } from "@/config/env";
import { iniciarRastreioDeCliques, isRotaInterna } from "@/lib/analytics";

/**
 * Google Analytics 4 do site público.
 *
 * - Consent Mode v2: o padrão "denied" é declarado no <head> (layout.tsx),
 *   antes de qualquer tag. Aqui só fazemos o `update` conforme o aceite.
 * - O gtag.js só é baixado depois do aceite de cookies de analytics
 *   (modo básico: nenhum dado vai ao Google antes do consentimento).
 * - Rotas internas (painel, login, APIs) nunca carregam o script nem
 *   enviam page_view ou eventos.
 * - `send_page_view: false`: o page_view é enviado só aqui, uma vez por
 *   rota, para não contar em dobro com o automático do `config`.
 */
export default function GoogleAnalytics() {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const scriptCarregado = useRef(false);
  const ultimoPageView = useRef<string | null>(null);

  const analyticsPermitido = !isLoading && hasConsent && preferences.analytics;
  const rotaInterna = isRotaInterna(pathname);

  // Consent Mode: refletir o aceite (ou a revogação) do visitante.
  useEffect(() => {
    if (isLoading || !hasConsent || typeof window.gtag !== "function") return;
    window.gtag("consent", "update", {
      analytics_storage: preferences.analytics ? "granted" : "denied",
      ad_storage: preferences.marketing ? "granted" : "denied",
      ad_user_data: preferences.marketing ? "granted" : "denied",
      ad_personalization: preferences.marketing ? "granted" : "denied",
      functionality_storage: preferences.functional ? "granted" : "denied",
      personalization_storage: preferences.marketing ? "granted" : "denied",
    });
  }, [preferences, hasConsent, isLoading]);

  // Carregar o gtag.js uma única vez, só no site público e com aceite.
  useEffect(() => {
    if (!analyticsPermitido || rotaInterna || scriptCarregado.current) return;
    if (typeof window.gtag !== "function") return;

    scriptCarregado.current = true;
    window.gtag("js", new Date());
    window.gtag("config", env.GA_ID, { send_page_view: false });
    // Segunda propriedade GA4 (em paralelo): eventos sem `send_to` vão às duas.
    if (env.GA_ID_2) {
      window.gtag("config", env.GA_ID_2, { send_page_view: false });
    }

    if (
      !document.querySelector('script[src*="googletagmanager.com/gtag/js"]')
    ) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${env.GA_ID}`;
      document.head.appendChild(script);
    }
  }, [analyticsPermitido, rotaInterna]);

  // page_view: um por rota pública (inclui navegação SPA).
  useEffect(() => {
    if (!analyticsPermitido || rotaInterna || !pathname) return;
    if (!scriptCarregado.current || typeof window.gtag !== "function") return;
    if (ultimoPageView.current === pathname) return;
    ultimoPageView.current = pathname;

    // Dois frames: o <title> da nova rota já foi aplicado pelo Next.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.gtag?.("event", "page_view", {
          page_path: pathname,
          page_location: window.location.href,
          page_title: document.title,
        });
      });
    });
  }, [pathname, analyticsPermitido, rotaInterna]);

  // Eventos de clique (WhatsApp, agendamento, blog, cards de serviço).
  useEffect(() => {
    if (!analyticsPermitido) return;
    return iniciarRastreioDeCliques();
  }, [analyticsPermitido]);

  return null;
}
