import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import "../styles/fonts.css";
import ConditionalLayout from "@/components/ConditionalLayout";
import AccessibilityAudit from "@/components/AccessibilityAudit";
import PerformanceOptimizer from "@/components/PerformanceOptimizer";
import PerformanceMonitor from "@/components/PerformanceMonitor";
import CookieBanner from "@/components/CookieBanner";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import ConditionalScripts from "@/components/ConditionalScripts";
import CriticalCSS from "@/components/CriticalCSS";
import ResourcePreloader from "@/components/ResourcePreloader";
import DebugERPUrl from "@/components/DebugERPUrl";
import { env } from "@/config/env";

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
    "adovogado trabalhista caxias do sul",
    "adovogado família caxias do sul",
    "adovogado criminal caxias do sul",
    "adovogado caxias do sul",
    "adovogado rio grande do sul",
    "adovogado são marcos",
    "adovogado bento gonçalves",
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
  },
  verification: {
    google: env.GOOGLE_SITE_VERIFICATION,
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
    <html lang="pt-BR">
      <head>
        {/* Preload das fontes locais */}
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
        <link
          rel="preload"
          href="/fonts/Lora-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Nunito-Bold_3_11zon.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Meta tags para compartilhamento social */}
        <meta name="theme-color" content="#1e40af" />
        <meta name="msapplication-TileColor" content="#1e40af" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <meta name="apple-mobile-web-app-title" content="Dra. Karine Paulino" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />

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
        {/* Google Analytics - Carrega sempre */}
        <Script
          strategy="afterInteractive"
          src={`https://www.googletagmanager.com/gtag/js?id=${env.GA_ID}`}
        />
        <Script
          id="google-analytics"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${env.GA_ID}', {
                page_path: window.location.pathname,
                anonymize_ip: true,
                cookie_flags: 'SameSite=None;Secure'
              });
            `,
          }}
        />

        <CriticalCSS />
        <ResourcePreloader />
        <AccessibilityAudit />
        <PerformanceOptimizer />
        <PerformanceMonitor />
        <ConditionalScripts />
        <ConditionalLayout>{children}</ConditionalLayout>
        <CookieBanner />
        <DebugERPUrl />
      </body>
    </html>
  );
}
