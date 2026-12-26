import {
  EMAIL,
  FOTO_KARINE,
  LOGO,
  OFFICE_ADDRESS,
  OFFICE_GEO,
  OPENING_HOURS,
  ORGANIZATION_ID,
  SAME_AS,
  SITE_URL,
  SOCIAL_IMAGE,
  TELEPHONE,
  absoluteUrl,
} from "@/data/escritorio";

interface LocalBusinessSchemaProps {
  cidade: string;
  cidadeSlug: string;
}

/**
 * Attorney das páginas /atuacao/*.
 *
 * O `address` e o `geo` são SEMPRE os da sede física em Caxias do Sul: o
 * escritório não tem endereço nas outras cidades, e declarar a cidade da
 * página como endereço seria uma informação enganosa de sede (Provimento
 * 205/2021 da OAB e diretrizes do Google). A cidade da página entra em
 * `areaServed`.
 */
export default function LocalBusinessSchema({
  cidade,
  cidadeSlug,
}: LocalBusinessSchemaProps) {
  const isSede = cidadeSlug === "caxias-do-sul";
  const url = `${SITE_URL}/atuacao/${cidadeSlug}`;

  const schema = {
    "@context": "https://schema.org",
    "@type": "Attorney",
    "@id": `${url}#attorney`,
    name: "Dra. Karine Paulino - Advogada Trabalhista",
    alternateName: "Karine Paulino Advogada",
    description: isSede
      ? "Advogada com atuação em Direito do Trabalho em Caxias do Sul. OAB/RS 137.760. Atendimento presencial e online."
      : `Advogada com atuação em Direito do Trabalho. Atendimento online em ${cidade} e presencial no escritório em Caxias do Sul. OAB/RS 137.760.`,
    url,
    image: [absoluteUrl(SOCIAL_IMAGE.path), absoluteUrl(FOTO_KARINE.path)],
    logo: absoluteUrl(LOGO.path),
    email: EMAIL,
    telephone: TELEPHONE,
    priceRange: "$$",
    parentOrganization: { "@id": ORGANIZATION_ID },
    areaServed: {
      "@type": "City",
      name: cidade,
      containedInPlace: {
        "@type": "State",
        name: "Rio Grande do Sul",
      },
    },
    address: OFFICE_ADDRESS,
    geo: OFFICE_GEO,
    openingHoursSpecification: OPENING_HOURS,
    sameAs: SAME_AS,
    knowsAbout: [
      "Direito do Trabalho",
      "Rescisão Contratual",
      "Verbas Rescisórias",
      "Ações Trabalhistas",
      "Acidente de Trabalho",
      "Assédio Moral",
      "FGTS",
      "Horas Extras",
    ],
    memberOf: {
      "@type": "Organization",
      name: "Ordem dos Advogados do Brasil - Seccional Rio Grande do Sul",
      alternateName: "OAB/RS",
    },
    hasCredential: {
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "Registro Profissional",
      recognizedBy: {
        "@type": "Organization",
        name: "OAB/RS",
      },
      identifier: "137.760",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
