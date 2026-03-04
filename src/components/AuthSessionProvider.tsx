"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";

if (typeof window !== "undefined") {
  // #region agent log
  fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runId: "auth-provider-runtime-debug-v1",
      hypothesisId: "H3",
      location: "src/components/AuthSessionProvider.tsx:6",
      message: "AuthSessionProvider module evaluated in browser",
      data: {
        sessionProviderType: typeof SessionProvider,
        sessionProviderIsTruthy: Boolean(SessionProvider),
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion
}

export default function AuthSessionProvider({
  children,
}: {
  children: ReactNode;
}) {
  // #region agent log
  fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runId: "auth-provider-runtime-debug-v1",
      hypothesisId: "H2",
      location: "src/components/AuthSessionProvider.tsx:26",
      message: "AuthSessionProvider render snapshot",
      data: {
        sessionProviderType: typeof SessionProvider,
        sessionProviderIsTruthy: Boolean(SessionProvider),
        childrenType: typeof children,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  return <SessionProvider>{children}</SessionProvider>;
}
