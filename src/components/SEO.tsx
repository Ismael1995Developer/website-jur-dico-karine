import { Metadata } from "next";
import { calculateExperience } from "@/hooks/useExperienceCalculation";
import { env } from "@/config/env";

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  ogImage?: string;
  ogType?: "website" | "article";
  articleAuthor?: string;
  articlePublishedTime?: string;
  articleModifiedTime?: string;
  noIndex?: boolean;
}

export function generateSEOMetadata({
  title = "Dra. Karine Paulino - Advogada",
  description = `Advogada em Direito do Trabalho com ${calculateExperience("2021-09-01")}+ anos de experiência. Atendimento personalizado e soluções jurídicas eficazes.`,
  keywords = [],
  canonical,
  ogImage = "/images/social-share-1200x630.webp",
  ogType = "website",
  articleAuthor = "Dra. Karine Paulino",
  articlePublishedTime,
  articleModifiedTime,
  noIndex = false,
}: SEOProps = {}): Metadata {
  const baseKeywords = [
    // Localização
    "advogada caxias do sul",
    "advogado caxias do sul",
    "escritório advocacia caxias do sul",
    "advogada rio grande do sul",
    "advogada são marcos",
    "advogada bento gonçalves",
    "advogada flores da cunha",

    // Especialidades principais
    "advogada direito trabalho",
    "advogada direito família",
    "advogada direito previdenciário",
    "advogada direito civil",
    "advogada direito penal",
    "advogada direito criminal",

    // Serviços específicos
    "rescisão contrato trabalho",
    "acidente trabalho advogada",
    "assédio moral trabalho",
    "verbas rescisórias",
    "divórcio consensual",
    "guarda compartilhada",
    "pensão alimentícia",
    "aposentadoria inss",
    "auxílio doença",
    "bpc loas",
    "negativação indevida",
    "danos morais",
    "defesa criminal",
    "habeas corpus",
    "medidas protetivas",

    // Atendimento
    "consulta jurídica online",
    "advogada whatsapp",
    "consultoria jurídica",

    // Identificação profissional
    "karine paulino advogada",
    "oab rs 137760",
    "dra karine paulino",
    "Viamão",
    "Porto Alegre",
    "Canoas",
    "Novo Hamburgo",
    "Gramado",
    "Santa Maria",
    "São Leopoldo",
    "Pelotas",
    "Santa Cruz do Sul",
    "Jaguarão",
  ];

  const allKeywords = [...baseKeywords, ...keywords];

  const metadata: Metadata = {
    title,
    description,
    keywords: allKeywords,
    authors: [{ name: "Dra. Karine Paulino" }],
    creator: "Dra. Karine Paulino",
    publisher: "Dra. Karine Paulino - Advogada",
    robots: noIndex
      ? { index: false, follow: false }
      : {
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
    alternates: {
      canonical: canonical ? `${env.SITE_URL}${canonical}` : env.SITE_URL,
    },
    openGraph: {
      type: ogType,
      locale: "pt_BR",
      url: canonical ? `${env.SITE_URL}${canonical}` : env.SITE_URL,
      siteName: "Dra. Karine Paulino - Advogada",
      title,
      description,
      images: [
        {
          url: `${env.SITE_URL}${ogImage}`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      ...(ogType === "article" && {
        article: {
          authors: [articleAuthor],
          ...(articlePublishedTime && { publishedTime: articlePublishedTime }),
          ...(articleModifiedTime && { modifiedTime: articleModifiedTime }),
        },
      }),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${env.SITE_URL}${ogImage}`],
    },
  };

  return metadata;
}

// Função para gerar structured data JSON-LD
export function generateStructuredData({
  title,
  description,
  canonical,
  ogType = "website",
  articleAuthor = "Dra. Karine Paulino",
  articlePublishedTime,
  articleModifiedTime,
}: SEOProps = {}) {
  const baseStructuredData = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Dra. Karine Paulino",
    jobTitle: "Advogada",
    description: `Advogada em Direito do Trabalho com ${calculateExperience("2021-09-01")}+ anos de experiência`,
    url: env.SITE_URL,
    sameAs: [
      "https://www.linkedin.com/in/karine-paulino",
      "https://www.instagram.com/karinepaulinoadv",
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: "Caxias do Sul",
      addressRegion: "RS",
      addressCountry: "BR",
    },
    telephone: "+55-54-99214-3922",
    email: "advkarinecorreia@gmail.com",
    image: `${env.SITE_URL}/images/logo-tranparente-e-circular.webp`,
    logo: `${env.SITE_URL}/images/logokarinepaulino.svg`,
    memberOf: {
      "@type": "Organization",
      name: "OAB/RS",
      identifier: "137.760",
    },
  };

  if (ogType === "article") {
    return {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: title,
      description,
      author: {
        "@type": "Person",
        name: articleAuthor,
      },
      publisher: {
        "@type": "Person",
        name: "Dra. Karine Paulino",
        logo: {
          "@type": "ImageObject",
          url: `${env.SITE_URL}/images/logokarinepaulino.svg`,
        },
      },
      datePublished: articlePublishedTime,
      dateModified: articleModifiedTime || articlePublishedTime,
      url: canonical ? `${env.SITE_URL}${canonical}` : env.SITE_URL,
      image: `${env.SITE_URL}/Logo-tranparente-e-circular.webp`,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": canonical ? `${env.SITE_URL}${canonical}` : env.SITE_URL,
      },
    };
  }

  return baseStructuredData;
}
