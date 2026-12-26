/**
 * Otimizações de bundle e code splitting
 */

import dynamic from "next/dynamic";

// Componentes pesados com lazy loading

// FAQ - Componente grande, lazy load
export const LazyFAQ = dynamic(() => import("@/components/FAQ"), {
  ssr: true,
});

// Calculadora - Componente interativo, lazy load
export const LazyCalculadora = dynamic(
  () => import("@/components/CalculadoraVerbas"),
  {
    ssr: false, // Não precisa de SSR
  },
);

// Mobile Menu - Apenas quando necessário
export const LazyMobileMenu = dynamic(() => import("@/components/MobileMenu"), {
  ssr: false,
});

// Cookie Banner - Não crítico
export const LazyCookieBanner = dynamic(
  () => import("@/components/CookieBanner"),
  {
    ssr: false,
  },
);

// Formulário de Contato - Lazy load
export const LazyContactForm = dynamic(
  () => import("@/components/ContactForm"),
  {
    ssr: true,
  },
);

// Charts/Gráficos - Apenas quando visível
export const LazyChart = dynamic(
  () => import("recharts").then((mod) => mod.LineChart),
  {
    ssr: false,
  },
);

// Preload de componentes críticos
export const preloadComponent = (importFn: () => Promise<unknown>) => {
  if (typeof window !== "undefined") {
    // Usar RAF duplo ao invés de requestIdleCallback para evitar timeout violations
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        importFn().catch(() => {
          // Silenciar erros de import
        });
      });
    });
  }
};

// Bundle analyzer helper
export const logBundleSize = (componentName: string) => {
  if (process.env.NODE_ENV === "development") {
    import("next/dynamic").then((_mod) => {
      console.log(`[Bundle] ${componentName} loaded`);
    });
  }
};
