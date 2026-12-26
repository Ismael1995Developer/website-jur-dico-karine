"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { env } from "@/config/env";
import { isRotaInterna } from "@/lib/analytics";

/**
 * Microsoft Clarity (mapa de calor e gravações de sessão).
 *
 * - Só carrega com NEXT_PUBLIC_CLARITY_ID definido; vazio, não faz nada.
 * - Só depois do aceite de cookies de analytics no banner.
 * - Nunca em rotas internas. Se o visitante navegar do site para uma rota
 *   interna com o Clarity já carregado, o conteúdo da página é mascarado
 *   (`data-clarity-mask`), para nada do painel aparecer nas gravações.
 */
export default function MicrosoftClarity() {
  const { preferences, hasConsent, isLoading } = useCookieConsent();
  const pathname = usePathname();
  const rotaInterna = isRotaInterna(pathname);

  useEffect(() => {
    const id = env.CLARITY_ID;
    if (!id || isLoading || !hasConsent || !preferences.analytics) return;
    if (rotaInterna || window.clarity) return;

    const clarity = ((...args: unknown[]) => {
      (clarity.q = clarity.q || []).push(args);
    }) as NonNullable<Window["clarity"]>;
    window.clarity = clarity;

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`;
    document.head.appendChild(script);

    // O visitante aceitou os cookies de analytics no banner.
    clarity("consent");
  }, [isLoading, hasConsent, preferences.analytics, rotaInterna]);

  useEffect(() => {
    if (!window.clarity) return;
    if (rotaInterna) document.body.setAttribute("data-clarity-mask", "True");
    else document.body.removeAttribute("data-clarity-mask");
  }, [rotaInterna]);

  return null;
}
