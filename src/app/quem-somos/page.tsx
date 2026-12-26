import { Metadata } from "next";
import { generateSEOMetadata } from "@/components/SEO";
import {
  HeroSection,
  AboutSection,
  MissionVisionValuesSection,
  SpecializationsSection,
  WhyChooseUsSection,
  AvaliacoesGoogleSection,
  CTASection,
} from "./sections";

export const metadata: Metadata = generateSEOMetadata({
  title: "Quem Somos - Dra. Karine Paulino | Advogada comprometida",
  description:
    "Conheça a história da Dra. Karine Paulino, advogada atuante em Direito do Trabalho, Família e Criminal. OAB/RS 137.760. Atendimento personalizado e comprometido.",
  keywords: [
    "quem somos",
    "dra karine paulino",
    "advogada",
    "história",
    "experiência",
    "especialização",
    "OAB RS",
    "advogada Rio Grande do Sul",
  ],
  canonical: "/quem-somos",
});

export default function QuemSomosPage() {
  return (
    <div className="min-h-screen bg-white">
      <HeroSection />
      <AboutSection />
      <MissionVisionValuesSection />
      <SpecializationsSection />
      <WhyChooseUsSection />
      <AvaliacoesGoogleSection />
      <CTASection />
    </div>
  );
}
