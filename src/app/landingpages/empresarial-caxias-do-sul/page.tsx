import { Metadata } from "next";
import { generateSEOMetadata } from "@/components/SEO";
import StructuredData from "@/components/StructuredData";
import LandingPageClient from "./LandingPageClient";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Assessoria Jurídica Empresarial em Caxias do Sul | Karine Paulino Advocacia",
  description:
    "Proteja sua empresa com assessoria jurídica preventiva em Caxias do Sul. Atendimento para MEI, autônomos e pequenas empresas. Evite processos trabalhistas e multas.",
  keywords: [
    "assessoria jurídica em Caxias do Sul",
    "advogado empresarial Caxias do Sul",
    "advogado para MEI Caxias do Sul",
    "consultoria jurídica empresarial RS",
    "advogado trabalhista empresarial Caxias",
    "assessoria jurídica preventiva",
    "advogado para pequenas empresas",
    "consultoria empresarial Caxias do Sul",
  ],
  canonical: "/landingpages/empresarial-caxias-do-sul",
});

// Schema Markup para SEO Local
const localBusinessSchema = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "Karine Paulino Advocacia",
  image: "https://karinepaulinoadvocacia.com.br/images/logokarinepaulino.svg",
  "@id": "https://karinepaulinoadvocacia.com.br",
  url: "https://karinepaulinoadvocacia.com.br/landingpages/empresarial-caxias-do-sul",
  telephone: "+55-54-92143-922",
  priceRange: "$$",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Caxias do Sul",
    addressRegion: "RS",
    addressCountry: "BR",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: "-29.1680",
    longitude: "-51.1798",
  },
  areaServed: {
    "@type": "City",
    name: "Caxias do Sul",
  },
};

const professionalServiceSchema = {
  name: "Assessoria Jurídica Empresarial",
  description:
    "Assessoria jurídica preventiva para pequenas empresas, MEI e autônomos em Caxias do Sul",
  provider: "Dra. Karine Paulino - Advogada",
  areaServed: ["Caxias do Sul"],
  serviceType: "Assessoria Jurídica Empresarial",
};

const faqSchema = {
  faqs: [
    {
      question: "Preciso de assessoria jurídica mesmo sendo MEI?",
      answer:
        "Sim! Mesmo sendo MEI, você precisa de orientação jurídica para evitar problemas trabalhistas, contratuais e fiscais. A assessoria preventiva ajuda a proteger seu negócio antes que problemas aconteçam.",
    },
    {
      question:
        "Qual a diferença entre advogado preventivo e advogado para processo?",
      answer:
        "O advogado preventivo atua ANTES dos problemas acontecerem, orientando sobre contratos, compliance e riscos jurídicos. O advogado para processo atua DEPOIS que o problema já virou ação judicial. A prevenção é sempre mais econômica e eficiente.",
    },
    {
      question: "A assessoria é mensal?",
      answer:
        "Oferecemos diferentes modalidades de assessoria, incluindo consultoria pontual e acompanhamento mensal. Entre em contato para conhecer o plano ideal para o seu negócio.",
    },
    {
      question: "Atende apenas Caxias do Sul?",
      answer:
        "Temos foco especial em Caxias do Sul, mas também atendemos empresas de outras cidades da região e de forma remota quando necessário.",
    },
    {
      question: "Como funciona o atendimento?",
      answer:
        "O atendimento pode ser presencial em Caxias do Sul ou remoto via videoconferência. Iniciamos com uma consulta para entender suas necessidades e depois definimos a melhor estratégia de acompanhamento jurídico.",
    },
  ],
};

export default function EmpresarialCaxiasLandingPage() {
  return (
    <>
      <StructuredData type="localBusiness" data={localBusinessSchema} />
      <StructuredData type="service" data={professionalServiceSchema} />
      <StructuredData type="faq" data={faqSchema} />
      <LandingPageClient />
    </>
  );
}
