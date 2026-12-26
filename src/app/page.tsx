import type { Metadata } from "next";
import Hero from "@/components/Hero";
import StructuredData from "@/components/StructuredData";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import ServicesSection from "@/components/sections/ServicesSection";
import ComoFunciona from "@/components/sections/ComoFunciona";
import AboutSection from "@/components/sections/AboutSection";
import AvaliacoesGoogle from "@/components/sections/AvaliacoesGoogle";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import FAQ from "@/components/FAQ";
import CTASection from "@/components/sections/CTASection";
import { homeFAQs } from "@/data/faqs";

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
      <StructuredData type="faq" data={{ faqs: homeFAQs }} />

      {/* Home em 7 blocos, na ordem em que o visitante decide (mobile =
          80% do tráfego): quem é e como falar → o que faz → como funciona →
          quem atende → o que dizem no Google → conteúdo → dúvidas + contato.
          Todos são componentes de servidor, sem animação de entrada. */}
      <Hero />
      <ServicesSection />
      <ComoFunciona mostrarCidades />
      <AboutSection />
      <AvaliacoesGoogle location="home_google_reviews" fundo="cinza" />
      <ArtigosRecentes
        titulo="Conteúdo informativo"
        descricao="Artigos recentes do blog para entender seus direitos."
        fundo="branco"
      />
      <FAQ faqs={homeFAQs} />
      <CTASection />
    </>
  );
}
