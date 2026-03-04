"use client";

import { useEffect, useState } from "react";
import PageViewTracker from "@/components/PageViewTracker";
import { useCookieConsent } from "@/hooks/useCookieConsent";

export default function PageViewTrackerClient() {
  const {
    hasConsent,
    preferences,
    isLoading: isConsentLoading,
  } = useCookieConsent();
  const [shouldTrack, setShouldTrack] = useState(false);

  useEffect(() => {
    if (isConsentLoading) return;

    if (hasConsent && preferences?.analytics) {
      setShouldTrack(true);
    } else {
      setShouldTrack(false);
    }
  }, [hasConsent, preferences?.analytics, isConsentLoading]);

  if (!shouldTrack || isConsentLoading) {
    return null;
  }

  return <PageViewTracker />;
}
