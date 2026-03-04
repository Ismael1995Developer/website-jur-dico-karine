import type { Metadata } from "next";
import "./globals.css";
import "../styles/fonts.css";
import PerformanceOptimizer from "@/components/PerformanceOptimizer";

import ConditionalLayoutWrapper from "@/components/ConditionalLayoutWrapper";
import PerformanceMonitor from "@/components/PerformanceMonitor";
import CookieBanner from "@/components/CookieBanner";
import ConditionalScripts from "@/components/ConditionalScripts";
import CriticalCSS from "@/components/CriticalCSS";
import ResourcePreloader from "@/components/ResourcePreloader";
import DebugERPUrl from "@/components/DebugERPUrl";
import GoogleAnalyticsClient from "@/components/GoogleAnalyticsClient";
import GoogleBusinessProfile from "@/components/GoogleBusinessProfile";
import VirtualSecretaryClient from "@/components/VirtualSecretaryClient";
import PageViewTrackerClient from "@/components/PageViewTrackerClient";
import BehaviorTrackerClient from "@/components/BehaviorTrackerClient";
import BehaviorIntelligenceProvider from "@/components/BehaviorIntelligenceProvider";
import OrganizationSchema from "@/components/structured-data/OrganizationSchema";
import { env } from "@/config/env";

// Viewport deve ser exportado separadamente no Next.js 15
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: "⚖️ Dra. Karine Paulino | Advogada atuante em Caxias do Sul-RS",
  description:
    "👩‍⚖️ Escritório de advocacia em Caxias do Sul-RS. Atuante em Direito do Trabalho, Família e Criminal. Atendimento humanizado e personalizado. 📱 OAB/RS 137.760 | Consulte via WhatsApp",
  keywords: [
    "advogados caxias do sul",
    "advogado caxias do sul",
    "advogado whats",
    "processo por calunia e difamação",
    "processo por calúnia e difamação",
    "escritório de advocacia em Caxias do sul",
    "processo por difamação",
    "advogada",
    "direito trabalhista",
    "direito família",
    "direito criminal",
    "consulta jurídica",
    "Rio Grande do Sul",
    "advogado trabalhista",
    "advogado família",
    "advogado criminal",
    "advocacia",
    "jurídico",
    "direito",
    "Caxias do Sul",
    "Bento Gonçalves",
    "Viamão",
    "Canoas",
    "Novo Hamburgo",
    "Gramado",
    "Santa Maria",
    "São Leopoldo",
    "Pelotas",
    "Santa Cruz do Sul",
    "Jaguarão",
    "Bento Gonçalves",
    "Viamão",
    "Canoas",
    "Novo Hamburgo",
    "Gramado",
    "Santa Maria",
    "São Leopoldo",
    "Pelotas",
    "Santa Cruz do Sul",
    "Jaguarão",
    "São Marcos",
    "OAB",
    "consulta jurídica",
    "Dra. Karine Paulino",
  ],
  authors: [{ name: "Dra. Karine Paulino" }],
  creator: "Dra. Karine Paulino",
  publisher: "Dra. Karine Paulino - Advogada",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      {
        url: "/images/logo-tranparente-e-circular.webp",
        sizes: "32x32",
        type: "image/webp",
      },
      {
        url: "/images/logo-tranparente-e-circular.webp",
        sizes: "16x16",
        type: "image/webp",
      },
    ],
    shortcut: "/images/logo-tranparente-e-circular.webp",
    apple: [
      {
        url: "/images/logo-tranparente-e-circular.webp",
        sizes: "180x180",
        type: "image/webp",
      },
    ],
  },
  alternates: {
    canonical: env.SITE_URL,
    languages: {
      "pt-BR": env.SITE_URL,
      "x-default": env.SITE_URL,
    },
  },
  verification: {
    google: env.GOOGLE_SITE_VERIFICATION,
    // Bing verification é feito via meta tag manual no head (linha ~125)
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: env.SITE_URL,
    siteName: "Dra. Karine Paulino - Advogada",
    title:
      "Dra. Karine Paulino - Advogada Caxias do Sul | Direito do Trabalho, Família e Criminal",
    description:
      "Advogada atuante em Direito do Trabalho, Família e Criminal em Caxias do Sul. Consulta jurídica personalizada e atendimento especializado. Entre em contato via WhatsApp.",
    images: [
      {
        url: `${env.SITE_URL}/images/social-share-1200x630.webp`,
        width: 1200,
        height: 630,
        alt: "Dra. Karine Paulino - Advogada Caxias do Sul",
        type: "image/webp",
      },
      {
        url: `${env.SITE_URL}/images/logo-tranparente-e-circular.webp`,
        width: 512,
        height: 512,
        alt: "Logo Dra. Karine Paulino",
        type: "image/webp",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@karinepaulino",
    creator: "@karinepaulino",
    title: "Dra. Karine Paulino - Advogada Caxias do Sul",
    description:
      "Advogada atuante em Direito do Trabalho, Família e Criminal. Consulta jurídica personalizada.",
    images: [`${env.SITE_URL}/images/social-share-1200x630.webp`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" data-scroll-behavior="smooth">
      <head>
        {/* Hreflang Tags - SEO Internacional */}
        <link rel="alternate" hrefLang="pt-BR" href={env.SITE_URL} />
        <link rel="alternate" hrefLang="x-default" href={env.SITE_URL} />

        {/* Preconnect removido: Google Analytics carrega apenas após consentimento, não precisa de preconnect inicial */}

        {/* Preload de fontes críticas - Reduz LCP delay e critical path latency */}
        {/* Fonte Nunito-Light é usada no Hero (elemento LCP) */}
        <link
          rel="preload"
          href="/fonts/Nunito-Light_10_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Fontes Lato são usadas em todo o site */}
        <link
          rel="preload"
          href="/fonts/Lato-Regular_8_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Lato-Bold_3_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Google Analytics - Inicializar apenas dataLayer no head */}
        {/* Script será carregado apenas após consentimento para melhor performance */}
        {/* suppressHydrationWarning necessário porque new Date() gera valores diferentes entre servidor e cliente */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              // Script será carregado dinamicamente após consentimento
            `,
          }}
        />

        {/* Preload da imagem LCP (Largest Contentful Paint) - CRÍTICO */}
        {/* Este preload garante que a imagem seja detectável no HTML inicial */}
        <link
          rel="preload"
          href="/images/foto-karine-home-page.webp"
          as="image"
          type="image/webp"
        />

        {/* Preload de fontes adicionais não críticas - carregar após fontes críticas */}
        <link
          rel="preload"
          href="/fonts/Lora-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Meta tags para compartilhamento social */}
        <meta name="theme-color" content="#1e40af" />
        <meta name="msapplication-TileColor" content="#1e40af" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <meta name="apple-mobile-web-app-title" content="Dra. Karine Paulino" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />

        {/* Bing specific meta tags - Logo nos resultados de busca */}
        <meta
          name="msapplication-TileImage"
          content={`${env.SITE_URL}/images/logo-tranparente-e-circular.webp`}
        />
        <meta
          name="msapplication-square150x150logo"
          content={`${env.SITE_URL}/images/logo-tranparente-e-circular.webp`}
        />
        <meta
          name="msapplication-wide310x150logo"
          content={`${env.SITE_URL}/images/logo-tranparente-e-circular.webp`}
        />
        <meta
          name="msapplication-square310x310logo"
          content={`${env.SITE_URL}/images/logo-tranparente-e-circular.webp`}
        />
        {/* Bing Site Verification */}
        <meta name="msvalidate.01" content="BF683DFFE6FBC46D904679C85BA255CA" />

        {/* WhatsApp específico */}
        <meta property="og:image:type" content="image/webp" />
        <meta
          property="og:image:secure_url"
          content={`${env.SITE_URL}/images/social-share-1200x630.webp`}
        />

        {/* LinkedIn */}
        <meta property="linkedin:owner" content="karinepaulino" />

        {/* Pinterest */}
        <meta name="pinterest-rich-pin" content="true" />
        <meta
          property="article:publisher"
          content="https://www.facebook.com/karinepaulino"
        />
      </head>
      <body className="font-sans antialiased">
        <BehaviorIntelligenceProvider>
          {/* Skip to Content - Acessibilidade */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-white focus:rounded-lg focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          >
            Pular para o conteúdo principal
          </a>

          <CriticalCSS />
          <ResourcePreloader />
          {/* DESABILITADO: AccessibilityAudit causa violações de setTimeout via polyfill requestidlecallback */}
          {/* {process.env.NODE_ENV === "development" && <AccessibilityAudit />} */}
          <PerformanceOptimizer />
          <PerformanceMonitor />
          <GoogleAnalyticsClient />
          <GoogleBusinessProfile />
          <OrganizationSchema />
          <ConditionalScripts />
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:302",
                    message: "Before ConditionalLayoutWrapper",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          <ConditionalLayoutWrapper>{children}</ConditionalLayoutWrapper>
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:304",
                    message: "After ConditionalLayoutWrapper",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          <CookieBanner />
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:306",
                    message: "After CookieBanner",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          <VirtualSecretaryClient />
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:308",
                    message: "After VirtualSecretaryClient",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          <PageViewTrackerClient />
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:310",
                    message: "After PageViewTrackerClient",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          <BehaviorTrackerClient />
          {/* #region agent log */}
          {(() => {
            try {
              fetch(
                "http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    location: "layout.tsx:312",
                    message: "After BehaviorTrackerClient",
                    data: {},
                    timestamp: Date.now(),
                    hypothesisId: "B6",
                  }),
                },
              ).catch(() => {});
            } catch {}
            return null;
          })()}
          {/* #endregion */}
          {process.env.NODE_ENV === "development" && <DebugERPUrl />}
        </BehaviorIntelligenceProvider>
      </body>
    </html>
  );
}
