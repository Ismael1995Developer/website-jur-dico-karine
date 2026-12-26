import type { Metadata } from "next";
import "./globals.css";
import "../styles/fonts.css";
import ConditionalLayout from "@/components/ConditionalLayout";
import PerformanceOptimizer from "@/components/PerformanceOptimizer";
import PerformanceMonitor from "@/components/PerformanceMonitor";
import CookieBanner from "@/components/CookieBanner";
import ConditionalScripts from "@/components/ConditionalScripts";
import CriticalCSS from "@/components/CriticalCSS";
import ResourcePreloader from "@/components/ResourcePreloader";
import GoogleAnalyticsClient from "@/components/GoogleAnalyticsClient";
import MicrosoftClarity from "@/components/MicrosoftClarity";
import VirtualSecretaryClient from "@/components/VirtualSecretaryClient";
import PageViewTrackerClient from "@/components/PageViewTrackerClient";
import BehaviorTrackerClient from "@/components/BehaviorTrackerClient";
import BehaviorIntelligenceProvider from "@/components/BehaviorIntelligenceProvider";
import OrganizationSchema from "@/components/structured-data/OrganizationSchema";
import { env } from "@/config/env";
import { SOCIAL_IMAGE } from "@/data/escritorio";

// Viewport deve ser exportado separadamente no Next.js 15
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: "Dra. Karine Paulino | Advogada atuante em Caxias do Sul-RS",
  description:
    "Escritório de advocacia em Caxias do Sul-RS. Atuante em Direito do Trabalho, Família e Criminal. Atendimento humanizado e personalizado. OAB/RS 137.760 | Consulte via WhatsApp",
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
    "São Marcos",
    "OAB",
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
  // Favicon em formatos aceitos pelo Google (ICO/PNG), todos quadrados e
  // servidos a partir de /public. WebP não é aceito como favicon na busca.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48 64x64" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  alternates: {
    // Canonical removido do global - será definido por página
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
      "Escritório de advocacia em Caxias do Sul com atuação em Direito do Trabalho, Família, Previdenciário, Cível e Penal. Atendimento presencial e online.",
    images: [
      {
        url: `${env.SITE_URL}${SOCIAL_IMAGE.path}`,
        width: SOCIAL_IMAGE.width,
        height: SOCIAL_IMAGE.height,
        alt: "Dra. Karine Paulino, advogada em Caxias do Sul/RS",
        type: SOCIAL_IMAGE.type,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@karinepaulino",
    creator: "@karinepaulino",
    title: "Dra. Karine Paulino - Advogada Caxias do Sul",
    description:
      "Escritório de advocacia em Caxias do Sul/RS. Atendimento presencial e online. OAB/RS 137.760.",
    images: [`${env.SITE_URL}${SOCIAL_IMAGE.path}`],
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
              // Consent Mode v2: tudo negado até o aceite no banner de cookies.
              // O gtag.js só é carregado depois do aceite (GoogleAnalytics.tsx).
              gtag('consent', 'default', {
                ad_storage: 'denied',
                ad_user_data: 'denied',
                ad_personalization: 'denied',
                analytics_storage: 'denied',
                functionality_storage: 'denied',
                personalization_storage: 'denied',
                security_storage: 'granted',
                wait_for_update: 500
              });
            `,
          }}
        />

        {/* Preload da imagem LCP: NÃO fazer manualmente aqui.
            O <Image priority> do Hero já gera o preload correto (com
            imagesrcset do /_next/image). Um preload manual de caminho cru
            apontava para .webp enquanto o Hero renderiza via otimizador,
            causando download desperdiçado + warning de "preload não usado". */}

        {/* Lora (serif) NÃO é preloaded: não aparece no above-the-fold
            (é usada em artigos do blog). Preload aqui competia banda com a
            imagem LCP. Carrega via @font-face com font-display: swap. */}

        {/* Meta tags para compartilhamento social */}
        <meta name="theme-color" content="#8B0000" />
        <meta name="msapplication-TileColor" content="#8B0000" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <meta name="apple-mobile-web-app-title" content="Dra. Karine Paulino" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />

        {/* Bing specific meta tags - Logo nos resultados de busca */}
        <meta
          name="msapplication-TileImage"
          content={`${env.SITE_URL}/icon-512.png`}
        />
        <meta
          name="msapplication-square150x150logo"
          content={`${env.SITE_URL}/icon-512.png`}
        />
        <meta
          name="msapplication-wide310x150logo"
          content={`${env.SITE_URL}/icon-512.png`}
        />
        <meta
          name="msapplication-square310x310logo"
          content={`${env.SITE_URL}/icon-512.png`}
        />
        {/* Bing Site Verification */}
        <meta name="msvalidate.01" content="BF683DFFE6FBC46D904679C85BA255CA" />

        {/* WhatsApp específico */}
        <meta property="og:image:type" content={SOCIAL_IMAGE.type} />
        <meta
          property="og:image:secure_url"
          content={`${env.SITE_URL}${SOCIAL_IMAGE.path}`}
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
          <MicrosoftClarity />
          <OrganizationSchema />
          <ConditionalScripts />
          <ConditionalLayout>{children}</ConditionalLayout>
          <CookieBanner />
          <VirtualSecretaryClient />
          <PageViewTrackerClient />
          <BehaviorTrackerClient />
        </BehaviorIntelligenceProvider>
      </body>
    </html>
  );
}
