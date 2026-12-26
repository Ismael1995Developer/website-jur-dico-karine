import { Metadata } from "next";

interface PageMetaProps {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: "website" | "article" | "book" | "profile";
  specialization?: "trabalhista" | "familia" | "criminal";
  keywords?: string[];
}

export function generatePageMetadata({
  title,
  description,
  image,
  url,
  type = "website",
  specialization,
  keywords = [],
}: PageMetaProps): Metadata {
  const baseUrl = "https://karinepaulinoadvocacia.com.br";

  // Títulos padrão por especialização
  const defaultTitles = {
    trabalhista: "Dra. Karine Paulino - Advogada Trabalhista Caxias do Sul",
    familia: "Dra. Karine Paulino - Advogada de Família Caxias do Sul",
    criminal: "Dra. Karine Paulino - Advogada Criminalista Caxias do Sul",
    default: "Dra. Karine Paulino - Advogada Caxias do Sul",
  };

  // Descrições padrão por especialização
  const defaultDescriptions = {
    trabalhista:
      "Advogada atuante em Direito do Trabalho em Caxias do Sul. Consultoria trabalhista, rescisões e direitos trabalhistas.",
    familia:
      "Advogada atuante em Direito de Família em Caxias do Sul. Divórcio, pensão alimentícia e guarda de filhos.",
    criminal:
      "Advogada atuante em Direito Criminal em Caxias do Sul. Defesa criminal e consultoria jurídica.",
    default:
      "Advogada atuante em Direito do Trabalho, Família e Criminal em Caxias do Sul. Consulta jurídica personalizada.",
  };

  // Imagens por especialização
  const defaultImages = {
    trabalhista: "/images/social-trabalhista-1200x630.webp",
    familia: "/images/social-familia-1200x630.webp",
    criminal: "/images/social-criminal-1200x630.webp",
    default: "/images/social-share-1200x630.webp",
  };

  // Keywords por especialização
  const defaultKeywords = {
    trabalhista: [
      "advogada trabalhista",
      "direito trabalhista",
      "rescisão trabalhista",
      "consulta trabalhista",
      "caxias do sul",
    ],
    familia: [
      "advogada família",
      "direito família",
      "divórcio",
      "pensão alimentícia",
      "guarda filhos",
      "caxias do sul",
    ],
    criminal: [
      "advogada criminal",
      "direito criminal",
      "defesa criminal",
      "advocacia criminal",
      "caxias do sul",
    ],
    default: [
      "advogada caxias do sul",
      "direito trabalhista",
      "direito família",
      "direito criminal",
      "consulta jurídica",
    ],
  };

  const finalTitle = title || defaultTitles[specialization || "default"];
  const finalDescription =
    description || defaultDescriptions[specialization || "default"];
  const finalImage = image || defaultImages[specialization || "default"];
  const finalUrl = url ? `${baseUrl}${url}` : baseUrl;
  const finalKeywords =
    keywords.length > 0
      ? keywords
      : defaultKeywords[specialization || "default"];

  return {
    title: finalTitle,
    description: finalDescription,
    keywords: finalKeywords,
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
    alternates: {
      canonical: finalUrl,
    },
    openGraph: {
      type,
      locale: "pt_BR",
      url: finalUrl,
      siteName: "Dra. Karine Paulino - Advogada",
      title: finalTitle,
      description: finalDescription,
      images: [
        {
          url: `${baseUrl}${finalImage}`,
          width: 1200,
          height: 630,
          alt: finalTitle,
          type: "image/webp",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@karinepaulino",
      creator: "@karinepaulino",
      title: finalTitle,
      description: finalDescription,
      images: [`${baseUrl}${finalImage}`],
    },
  };
}
