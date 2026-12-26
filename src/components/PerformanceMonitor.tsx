"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

/**
 * Registra erros de JavaScript não tratados no logger do site.
 *
 * As métricas de Web Vitals (LCP, FID, CLS) deixaram de ser enviadas ao GA4
 * como eventos: geravam um evento por mudança de layout, poluíam o relatório
 * de eventos e eram enviadas até no painel. Os dados de experiência real
 * continuam no Search Console (Core Web Vitals) e no PageSpeed Insights.
 */
export default function PerformanceMonitor() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    const handleError = (event: ErrorEvent) => {
      logger.error("Erro não tratado", {
        component: "GlobalErrorHandler",
        data: {
          message: event.message,
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
        },
      });
    };

    window.addEventListener("error", handleError);
    return () => window.removeEventListener("error", handleError);
  }, []);

  return null;
}
