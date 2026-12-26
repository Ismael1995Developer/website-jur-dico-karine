"use client";

import { useState, useEffect } from "react";
import { behaviorDebug } from "@/lib/behavior-tracker/debug";

import { COOKIE_CONSENT_STORAGE_KEY } from "@/lib/consentimento";

export { COOKIE_CONSENT_STORAGE_KEY };
export const COOKIE_CONSENT_CHANGE_EVENT = "cookie-consent-change";

export interface CookiePreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  functional: boolean;
}

const DEFAULT_PREFERENCES: CookiePreferences = {
  necessary: true,
  analytics: false,
  marketing: false,
  functional: false,
};

export function notifyCookieConsentChange() {
  window.dispatchEvent(new Event(COOKIE_CONSENT_CHANGE_EVENT));
}

export function useCookieConsent() {
  const [preferences, setPreferences] =
    useState<CookiePreferences>(DEFAULT_PREFERENCES);
  const [hasConsent, setHasConsent] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Verificar se estamos no cliente antes de acessar localStorage
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      setIsLoading(false);
      return;
    }

    const syncConsent = () => {
      try {
        const savedConsent = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);

        if (!savedConsent) {
          setPreferences(DEFAULT_PREFERENCES);
          setHasConsent(false);
          return;
        }

        const savedPreferences = JSON.parse(savedConsent) as CookiePreferences;
        const normalizedPreferences: CookiePreferences = {
          necessary: true,
          analytics: Boolean(savedPreferences.analytics),
          marketing: Boolean(savedPreferences.marketing),
          functional: Boolean(savedPreferences.functional),
        };

        setPreferences(normalizedPreferences);
        setHasConsent(true);
        behaviorDebug("consent:loaded", {
          hasConsent: true,
          analytics: normalizedPreferences.analytics,
          marketing: normalizedPreferences.marketing,
          functional: normalizedPreferences.functional,
        });
      } catch (error) {
        console.error("Erro ao carregar consentimento:", error);
        setPreferences(DEFAULT_PREFERENCES);
        setHasConsent(false);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === COOKIE_CONSENT_STORAGE_KEY) syncConsent();
    };

    syncConsent();
    setIsLoading(false);
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncConsent);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncConsent);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const updatePreferences = (newPreferences: Partial<CookiePreferences>) => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }

    const updatedPreferences = {
      ...preferences,
      ...newPreferences,
      necessary: true, // Sempre true
    };
    setPreferences(updatedPreferences);
    localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify(updatedPreferences),
    );
    setHasConsent(true);
    notifyCookieConsentChange();
  };

  const acceptAll = () => {
    const allAccepted = {
      necessary: true,
      analytics: true,
      marketing: true,
      functional: true,
    };
    updatePreferences(allAccepted);
  };

  const rejectAll = () => {
    const onlyNecessary = {
      necessary: true,
      analytics: false,
      marketing: false,
      functional: false,
    };
    updatePreferences(onlyNecessary);
  };

  const resetConsent = () => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }

    localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
    setPreferences(DEFAULT_PREFERENCES);
    setHasConsent(false);
    notifyCookieConsentChange();
  };

  return {
    preferences,
    hasConsent,
    isLoading,
    updatePreferences,
    acceptAll,
    rejectAll,
    resetConsent,
  };
}
