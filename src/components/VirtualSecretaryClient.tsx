"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { isAreaAdministrativa } from "@/config/painel";

// Dynamic import com SSR desabilitado
// O componente VirtualSecretary já tem lógica de scroll trigger interna
const VirtualSecretary = dynamic(() => import("./VirtualSecretary"), {
  ssr: false,
});

export default function VirtualSecretaryClient() {
  const pathname = usePathname();
  const { hasConsent, isLoading: isConsentLoading } = useCookieConsent();
  const [shouldRender, setShouldRender] = useState(false);

  // A assistente é exclusiva das páginas públicas do site: não aparece no
  // painel nem na tela de login.
  const isPanel = isAreaAdministrativa(pathname);

  // Aguardar consentimento ser carregado
  useEffect(() => {
    if (isConsentLoading) return;

    // Renderizar sempre após verificar o consentimento
    // A secretária virtual é uma funcionalidade essencial, não depende de cookies
    // Aguardar um pouco para não competir com o banner de cookies
    const timer = setTimeout(
      () => {
        setShouldRender(true);
      },
      hasConsent ? 500 : 3000,
    ); // Se já tem consentimento, aguardar menos tempo

    return () => clearTimeout(timer);
  }, [hasConsent, isConsentLoading]);

  // Não renderizar no painel administrativo nem antes do consentimento.
  if (isPanel || !shouldRender || isConsentLoading) {
    return null;
  }

  return (
    <ErrorBoundary fallback={null}>
      <VirtualSecretary />
    </ErrorBoundary>
  );
}
