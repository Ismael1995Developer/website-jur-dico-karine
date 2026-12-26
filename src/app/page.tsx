import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Hero from "@/components/Hero";
import StructuredData from "@/components/StructuredData";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import {
  ServicesSection,
  SpecificServicesSection,
  AboutSection,
  StatsSection,
} from "@/components/sections";
import MostVisitedServicesSectionClient from "@/components/sections/MostVisitedServicesSectionClient";
import RecommendedServicesSectionClient from "@/components/sections/RecommendedServicesSectionClient";
import { generalFAQs } from "@/data/faqs";

// Code splitting: Componentes abaixo da dobra com lazy loading
// Mantém SSR para SEO, mas reduz bundle inicial
const CidadesAtuacao = dynamic(
  () => import("@/components/sections/CidadesAtuacao"),
  {
    ssr: true,
  },
);

// CalculadoraVerbas - Componente interativo, pode ser lazy loaded
// Usar ssr: true para manter SEO, mas carregar apenas quando necessário
const CalculadoraVerbas = dynamic(
  () => import("@/components/CalculadoraVerbas"),
  {
    ssr: true, // Manter SSR para SEO
  },
);

const EtapasAtendimento = dynamic(
  () => import("@/components/sections/EtapasAtendimento"),
  {
    ssr: true,
  },
);

const AtendimentoDigital = dynamic(
  () => import("@/components/sections/AtendimentoDigital"),
  {
    ssr: true,
  },
);

const FAQ = dynamic(() => import("@/components/FAQ"), {
  ssr: true,
});

const CTASection = dynamic(() => import("@/components/sections/CTASection"), {
  ssr: true,
});

import { env } from "@/config/env";
import { SITE_URL, SOCIAL_IMAGE } from "@/data/escritorio";

// Home = escritório (todas as áreas). A busca "advogado trabalhista em Caxias
// do Sul" fica com /atuacao/caxias-do-sul, para as duas não disputarem a
// mesma consulta. Texto informativo, sem urgência comercial (OAB).
const HOME_TITLE = "Advocacia em Caxias do Sul/RS | Dra. Karine Paulino";
const HOME_DESCRIPTION =
  "Escritório de advocacia em Caxias do Sul: Direito do Trabalho, Família, Previdenciário, Cível e Penal. Atendimento presencial e online. OAB/RS 137.760.";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = env.SITE_URL;
  const title = HOME_TITLE;
  const description = HOME_DESCRIPTION;

  return {
    title,
    description,
    keywords: [
      "advocacia Caxias do Sul",
      "escritório de advocacia Caxias do Sul",
      "advogada Caxias do Sul",
      "advogada trabalhista",
      "direito de família",
      "direito previdenciário",
      "direito cível",
      "direito penal",
    ],
    authors: [{ name: "Dra. Karine Paulino" }],
    creator: "Dra. Karine Paulino",
    alternates: {
      canonical: `${siteUrl}/`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "pt_BR",
      siteName: "Dra. Karine Paulino - Advogada",
      url: siteUrl,
      images: [
        {
          url: `${siteUrl}${SOCIAL_IMAGE.path}`,
          width: SOCIAL_IMAGE.width,
          height: SOCIAL_IMAGE.height,
          alt: "Dra. Karine Paulino, advogada em Caxias do Sul/RS",
          type: SOCIAL_IMAGE.type,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${siteUrl}${SOCIAL_IMAGE.path}`],
      creator: "@karinepaulino",
      site: "@karinepaulino",
    },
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
  };
}

// Configuração de revalidação (ISR - Incremental Static Regeneration)
export const revalidate = 3600; // 1 hora

export default function Home() {
  return (
    <>
      {/* Structured Data - Scripts JSON-LD não afetam landmarks.
          O LegalService #organization já vem do layout (OrganizationSchema):
          não repetir aqui. */}
      <WebPageSchema
        url={`${SITE_URL}/`}
        name={HOME_TITLE}
        description={HOME_DESCRIPTION}
      />
      <StructuredData type="person" data={{}} />
      <StructuredData type="faq" data={{ faqs: generalFAQs }} />

      {/* Hero Section - Agora dinâmico com localização */}
      <Hero />

      {/* Services Section */}
      <ServicesSection />

      {/* Most Visited Services - Baseado em comportamento */}
      <MostVisitedServicesSectionClient />

      {/* About Section */}
      <AboutSection />

      {/* Stats Section */}
      <StatsSection />

      {/* Specific Services Section */}
      <SpecificServicesSection />

      {/* Recommended Services - Baseado em comportamento */}
      <RecommendedServicesSectionClient />

      {/* Cidades de Atuação */}
      <CidadesAtuacao />

      {/* Calculadora de Verbas */}
      <CalculadoraVerbas />

      {/* Etapas de Atendimento */}
      <EtapasAtendimento />

      {/* Atendimento Digital */}
      <AtendimentoDigital />

      {/* FAQ Section */}
      <FAQ faqs={generalFAQs} />

      {/* CTA Section */}
      <CTASection />
    </>
  );
}
