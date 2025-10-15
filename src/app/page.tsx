import type { Metadata } from "next";
import Hero from "@/components/Hero";
import FAQ from "@/components/FAQ";
import CalculadoraVerbas from "@/components/CalculadoraVerbas";
import StructuredData from "@/components/StructuredData";
import {
  ServicesSection,
  SpecificServicesSection,
  AboutSection,
  StatsSection,
  CTASection,
  EtapasAtendimento,
  AtendimentoDigital,
} from "@/components/sections";
import CidadesAtuacao from "@/components/sections/CidadesAtuacao";
import { generalFAQs } from "@/data/faqs";

// Metadata para SEO e compartilhamento
export const metadata: Metadata = {
  title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
  description:
    "Advogada especializada em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes. OAB/RS 137.760",
  keywords: [
    "advogada",
    "direito do trabalho",
    "direito de família",
    "direito criminal",
    "OAB RS",
    "advogada Porto Alegre",
    "consultoria jurídica",
  ],
  authors: [{ name: "Dra. Karine Paulino" }],
  creator: "Dra. Karine Paulino",
  openGraph: {
    title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
    description:
      "Advogada especializada em Direito do Trabalho, Família e Criminal. Atendimento personalizado e soluções jurídicas eficazes.",
    type: "website",
    locale: "pt_BR",
    siteName: "Dra. Karine Paulino",
    url: "https://karinepaulino.com.br",
    images: [
      {
        url: "https://karinepaulino.com.br/images/logokarinepaulino.svg",
        width: 500,
        height: 500,
        alt: "Dra. Karine Paulino - Advogada OAB/RS 137.760",
        type: "image/svg+xml",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advogada Karine Paulino - Direito Trabalho, Família e Criminal",
    description:
      "Advogada Atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760",
    images: ["https://karinepaulino.com.br/images/logokarinepaulino.svg"],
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

// Configuração de revalidação (ISR - Incremental Static Regeneration)
export const revalidate = 3600; // 1 hora

export default function Home() {
  return (
    <>
      {/* Structured Data */}
      <StructuredData type="organization" data={{}} />
      <StructuredData type="person" data={{}} />
      <StructuredData type="faq" data={{ faqs: generalFAQs }} />

      <main>
        {/* Hero Section */}
        <Hero />

        {/* Services Section */}
        <ServicesSection />

        {/* About Section */}
        <AboutSection />

        {/* Stats Section */}
        <StatsSection />

        {/* Specific Services Section */}
        <SpecificServicesSection />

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
      </main>
    </>
  );
}
