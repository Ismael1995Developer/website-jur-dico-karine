"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Layout from "@/components/Layout";

interface ConditionalLayoutProps {
  children: React.ReactNode;
}

export default function ConditionalLayout({
  children,
}: ConditionalLayoutProps) {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "ConditionalLayout.tsx:13",
        message: "ConditionalLayout render start",
        data: { hasChildren: !!children },
        timestamp: Date.now(),
        hypothesisId: "B5",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Durante SSR, sempre renderizar com Layout para evitar divergência
  // Após montagem no cliente, verificar se é landing page
  const isLandingPage = mounted && pathname?.startsWith("/landingpages");
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "ConditionalLayout.tsx:33",
        message: "ConditionalLayout branch decision",
        data: { mounted, pathname, isLandingPage },
        timestamp: Date.now(),
        hypothesisId: "B5",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion

  // Não aplicar Header/Footer para landing pages (apenas após montagem)
  if (isLandingPage) {
    return <>{children}</>;
  }

  // Aplicar o Layout geral para todas as outras páginas
  return <Layout>{children}</Layout>;
}
