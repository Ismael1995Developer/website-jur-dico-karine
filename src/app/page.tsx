import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Hero from "@/components/Hero";
import StructuredData from "@/components/StructuredData";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import { ServicesSection, AboutSection } from "@/components/sections";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import { generalFAQs } from "@/data/faqs";

// Code splitting: componentes abaixo da dobra (mantêm SSR para SEO).
const EtapasAtendimento = dynamic(
  () => import("@/components/sections/EtapasAtendimento"),
  { ssr: true },
);
const CidadesAtuacao = dynamic(
  () => import("@/components/sections/CidadesAtuacao"),
  { ssr: true },
);
const FAQ = dynamic(() => import("@/components/FAQ"), { ssr: true });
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

      {/* Home enxuta (mobile = 80% do tráfego): o essencial, na ordem em
          que o visitante decide. Seções removidas: serviços mais vistos e
          recomendados, números, serviços específicos, calculadora (continua
          em /servicos/trabalho/verbas-rescisorias) e atendimento digital. */}
      <Hero />
      <ServicesSection />
      <AboutSection />
      <EtapasAtendimento />
      <CidadesAtuacao />
      <ArtigosRecentes fundo="cinza" />
      <FAQ faqs={generalFAQs} />
      <CTASection />
    </>
  );
}
