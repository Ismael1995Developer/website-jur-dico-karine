"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { env } from "@/config/env";
import { isRotaInterna } from "@/lib/analytics";

export default function ConditionalScripts() {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);

  const loadAnalyticsScripts = useCallback(() => {
    // Google Analytics já é carregado pelo componente GoogleAnalytics
    // Removido console.log - não necessário em produção
  }, []);

  const loadMarketingScripts = useCallback(() => {
    // Facebook Pixel (Meta)
    if (env.FB_PIXEL_ID) {
      loadFacebookPixel(env.FB_PIXEL_ID);

      if (
        typeof window.fbq === "function" &&
        lastTrackedPath.current !== pathname
      ) {
        window.fbq("track", "PageView");
        lastTrackedPath.current = pathname;
      }
    }

    // Google Ads
    if (env.GA_ADS_ID) {
      loadGoogleAds(env.GA_ADS_ID);
    }

    // Removido console.log - não necessário em produção
  }, [pathname]);

  const loadFunctionalScripts = useCallback(() => {
    // Scripts funcionais como chat, mapas, etc.
    // Removido console.log - não necessário em produção
  }, []);

  useEffect(() => {
    // Rotas internas (painel, login) não carregam scripts de terceiros.
    if (isLoading || !hasConsent || isRotaInterna(pathname)) return;

    // Carregar scripts baseado no consentimento
    if (preferences.analytics) {
      loadAnalyticsScripts();
    }
    if (preferences.marketing) {
      loadMarketingScripts();
    }
    if (preferences.functional) {
      loadFunctionalScripts();
    }
  }, [
    preferences,
    hasConsent,
    isLoading,
    pathname,
    loadAnalyticsScripts,
    loadMarketingScripts,
    loadFunctionalScripts,
  ]);

  const loadFacebookPixel = (pixelId: string) => {
    if (typeof window.fbq === "function") return; // Já carregado

    // Carregar script do Facebook Pixel
    const script = document.createElement("script");
    script.innerHTML = `
      !function(f,b,e,v,n,t,s)
      {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)}(window, document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '${pixelId}');
    `;
    document.head.appendChild(script);

    // Adicionar noscript para fallback
    const noscript = document.createElement("noscript");
    noscript.innerHTML = `<img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${pixelId}&ev=PageView&noscript=1" />`;
    document.head.appendChild(noscript);
  };

  const loadGoogleAds = (adsId: string) => {
    if (typeof window.gtag === "function") return; // Já carregado pelo Google Analytics

    // Configurar Google Ads
    window.dataLayer = window.dataLayer || [];
    function gtag(...args: unknown[]) {
      window.dataLayer.push(args);
    }
    window.gtag = gtag;

    gtag("js", new Date());
    gtag("config", adsId, {
      anonymize_ip: true,
    });
  };

  return null;
}
