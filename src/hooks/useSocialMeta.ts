import { useMemo } from "react";

interface UseSocialMetaProps {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: string;
  specialization?: "trabalhista" | "familia" | "criminal";
}

export function useSocialMeta({
  title,
  description,
  image,
  url,
  type = "website",
  specialization,
}: UseSocialMetaProps = {}) {
  const baseUrl = "https://karinepaulinoadvocacia.com.br";

  const socialMeta = useMemo(() => {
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

    const finalTitle = title || defaultTitles[specialization || "default"];
    const finalDescription =
      description || defaultDescriptions[specialization || "default"];
    const finalImage = image || defaultImages[specialization || "default"];
    const finalUrl = url ? `${baseUrl}${url}` : baseUrl;

    return {
      title: finalTitle,
      description: finalDescription,
      image: `${baseUrl}${finalImage}`,
      url: finalUrl,
      type,
      siteName: "Dra. Karine Paulino - Advogada",
      locale: "pt_BR",
      twitterCard: "summary_large_image",
      twitterSite: "@karinepaulino",
      twitterCreator: "@karinepaulino",
    };
  }, [title, description, image, url, type, specialization]);

  return socialMeta;
}
