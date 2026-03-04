"use client";

import { useEffect, useState } from "react";
import VirtualSecretary from "@/components/VirtualSecretary";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export default function VirtualSecretaryClient() {
  const { hasConsent, isLoading: isConsentLoading } = useCookieConsent();
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (isConsentLoading) return;

    const timer = setTimeout(
      () => {
        setShouldRender(true);
      },
      hasConsent ? 500 : 3000,
    );

    return () => clearTimeout(timer);
  }, [hasConsent, isConsentLoading]);

  if (!shouldRender || isConsentLoading) {
    return null;
  }

  return (
    <ErrorBoundary fallback={null}>
      <VirtualSecretary />
    </ErrorBoundary>
  );
}
