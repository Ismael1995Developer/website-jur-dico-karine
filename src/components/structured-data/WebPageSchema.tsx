import {
  ORGANIZATION_ID,
  SITE_URL,
  WEBSITE_ID,
  socialImageObject,
} from "@/data/escritorio";

interface WebPageSchemaProps {
  /** URL canônica absoluta da página. */
  url: string;
  /** Mesmo texto do <title>. */
  name: string;
  /** Mesmo texto da meta description. */
  description: string;
}

/**
 * Bloco WebPage com `primaryImageOfPage` apontando para a imagem social
 * 1200x630 (que existe em /public). Ajuda o Google a escolher a miniatura
 * exibida ao lado do resultado na busca mobile.
 */
export default function WebPageSchema({
  url,
  name,
  description,
}: WebPageSchemaProps) {
  const image = socialImageObject();

  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    description,
    inLanguage: "pt-BR",
    isPartOf: {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      url: SITE_URL,
      name: "Dra. Karine Paulino - Advogada",
    },
    about: { "@id": ORGANIZATION_ID },
    primaryImageOfPage: image,
    image,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
