import {
  FORMACAO,
  EMAIL,
  FOTO_KARINE,
  LOGO,
  OFFICE_ADDRESS,
  OFFICE_GEO,
  OPENING_HOURS,
  ORGANIZATION_ID,
  PERSON_ID,
  SAME_AS,
  SITE_URL,
  SOCIAL_IMAGE,
  TELEPHONE,
  absoluteUrl,
  ESCRITORIO_ABERTURA,
} from "@/data/escritorio";

// Structured Data para SEO avançado
export interface StructuredDataProps {
  type:
    | "organization"
    | "person"
    | "professionalService"
    | "legalService"
    | "faq"
    | "breadcrumb"
    | "article"
    | "service";
  data: unknown;
}

// Dados da organização/escritório.
// ÚNICA entidade com @id #organization: é renderizada em todas as páginas pelo
// layout (OrganizationSchema). Não renderize de novo em páginas específicas.
const cidadeAtendida = (name: string) => ({
  "@type": "City",
  name,
  containedInPlace: { "@type": "State", name: "Rio Grande do Sul" },
});

export const organizationData = {
  "@context": "https://schema.org",
  "@type": "LegalService",
  "@id": ORGANIZATION_ID,
  name: "Dra. Karine Paulino - Advogada",
  alternateName: "Karine Paulino Advocacia",
  legalName: "Karine Paulino Advocacia",
  description:
    "Escritório de advocacia em Caxias do Sul-RS com atuação em Direito do Trabalho, Família, Previdenciário, Cível e Penal. OAB/RS 137.760. Atendimento presencial e online.",
  url: SITE_URL,
  logo: {
    "@type": "ImageObject",
    url: absoluteUrl(LOGO.path),
    width: LOGO.width,
    height: LOGO.height,
  },
  image: [absoluteUrl(SOCIAL_IMAGE.path), absoluteUrl(FOTO_KARINE.path)],
  telephone: TELEPHONE,
  email: EMAIL,
  address: OFFICE_ADDRESS,
  geo: OFFICE_GEO,
  openingHoursSpecification: OPENING_HOURS,
  contactPoint: {
    "@type": "ContactPoint",
    telephone: TELEPHONE,
    contactType: "customer service",
    areaServed: "BR",
    availableLanguage: "pt-BR",
  },
  priceRange: "$$",
  currenciesAccepted: "BRL",
  areaServed: [
    ...[
      "Caxias do Sul",
      "Bento Gonçalves",
      "Farroupilha",
      "Flores da Cunha",
      "São Marcos",
      "Garibaldi",
      "Carlos Barbosa",
      "Nova Petrópolis",
      "Antônio Prado",
      "São Sebastião do Caí",
      "Capão da Canoa",
    ].map(cidadeAtendida),
    { "@type": "State", name: "Rio Grande do Sul", addressCountry: "BR" },
  ],
  knowsAbout: [
    "Direito do Trabalho",
    "Direito de Família",
    "Direito Previdenciário",
    "Direito Civil",
    "Direito Penal",
    "Direito Empresarial",
  ],
  founder: { "@id": PERSON_ID },
  memberOf: {
    "@type": "Organization",
    name: "Ordem dos Advogados do Brasil - Seccional Rio Grande do Sul",
    alternateName: "OAB/RS",
  },
  sameAs: SAME_AS,
  foundingDate: ESCRITORIO_ABERTURA.iso,
  taxID: "67.112.211/0001-97",
};

// Dados da pessoa/advogada
export const personData = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": PERSON_ID,
  name: "Dra. Karine Paulino",
  alternateName: "Karine Paulino",
  givenName: "Karine",
  familyName: "Paulino",
  honorificPrefix: "Dra.",
  jobTitle: "Advogada",
  description:
    "Advogada com atuação em Direito do Trabalho, Família, Previdenciário, Cível e Penal. OAB/RS 137.760",
  url: SITE_URL,
  image: {
    "@type": "ImageObject",
    url: absoluteUrl(FOTO_KARINE.path),
    width: FOTO_KARINE.width,
    height: FOTO_KARINE.height,
  },
  telephone: TELEPHONE,
  email: EMAIL,
  address: OFFICE_ADDRESS,
  worksFor: { "@id": ORGANIZATION_ID },
  hasCredential: [
    {
      "@type": "EducationalOccupationalCredential",
      name: "OAB/RS 137.760",
      credentialCategory: "Professional License",
      recognizedBy: {
        "@type": "Organization",
        name: "Ordem dos Advogados do Brasil - Seção RS",
      },
    },
    {
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "degree",
      name: `Graduação em ${FORMACAO.graduacao}`,
    },
    ...FORMACAO.posGraduacoes.map((curso) => ({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "Pós-graduação",
      name: `Pós-graduação em ${curso}`,
    })),
  ],
  knowsAbout: [
    "Direito do Trabalho",
    "Direito de Família",
    "Direito Penal",
    "Direito Previdenciário",
    "Direito Civil",
    "Direito Empresarial",
  ],
  // Mesmo dado exibido na Home e em /quem-somos (FORMACAO).
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: FORMACAO.instituicaoGraduacao,
  },
  sameAs: SAME_AS,
  gender: "Female",
  nationality: "Brazilian",
};

// FAQ Structured Data
export const generateFAQData = (
  faqs: Array<{ question: string; answer: string }>,
) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
});

// Breadcrumb Structured Data
export const generateBreadcrumbData = (
  items: Array<{ name: string; url: string }>,
) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: item.url,
  })),
});

// Article Structured Data
export const generateArticleData = ({
  headline,
  description,
  author,
  datePublished,
  dateModified,
  image,
  url,
}: {
  headline: string;
  description: string;
  author: string;
  datePublished: string;
  dateModified: string;
  image: string;
  url: string;
}) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline,
  description,
  author: {
    "@type": "Person",
    name: author,
  },
  publisher: {
    "@type": "Organization",
    name: "Dra. Karine Paulino - Advogada",
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(LOGO.path),
    },
  },
  datePublished,
  dateModified,
  image: {
    "@type": "ImageObject",
    url: image,
  },
  url,
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": url,
  },
});

// Service Structured Data
export const generateServiceData = ({
  name,
  description,
  provider,
  areaServed,
  serviceType,
  offers,
}: {
  name: string;
  description: string;
  provider: string;
  areaServed: string[];
  serviceType: string;
  offers?: Record<string, unknown>;
}) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  name,
  description,
  provider: {
    "@type": "LegalService",
    name: provider,
  },
  areaServed: areaServed.map((area) => ({
    "@type": "City",
    name: area,
    addressRegion: "RS",
    addressCountry: "BR",
  })),
  serviceType,
  offers: offers || {
    "@type": "Offer",
    availability: "https://schema.org/InStock",
    priceCurrency: "BRL",
  },
});

// Local Business Structured Data
// Alias da entidade única do escritório (evita um segundo LegalService com
// horário ou endereço divergentes).
export const localBusinessData = organizationData;

// WebSite Structured Data
export const websiteData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://karinepaulinoadvocacia.com.br/#website",
  url: "https://karinepaulinoadvocacia.com.br",
  name: "Dra. Karine Paulino - Advogada",
  description: "Advocacia atuante em Direito do Trabalho, Família e Criminal",
  publisher: {
    "@id": ORGANIZATION_ID,
  },
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate:
        "https://karinepaulinoadvocacia.com.br/blog?q={search_term_string}",
    },
    "query-input": "required name=search_term_string",
  },
  inLanguage: "pt-BR",
};

// WebPage Structured Data
export const generateWebPageData = ({
  name,
  description,
  url,
  isPartOf,
  about,
  mainEntity,
}: {
  name: string;
  description: string;
  url: string;
  isPartOf: string;
  about?: Record<string, unknown>;
  mainEntity?: Record<string, unknown>;
}) => ({
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": url,
  name,
  description,
  url,
  isPartOf: {
    "@id": isPartOf,
  },
  about: about || {
    "@type": "Thing",
    name: "Advocacia",
  },
  mainEntity: mainEntity || {
    "@type": "LegalService",
    name: "Dra. Karine Paulino - Advogada",
  },
  inLanguage: "pt-BR",
});
