interface LocalBusinessSchemaProps {
  cidade: string;
  cidadeSlug: string;
}

export default function LocalBusinessSchema({
  cidade,
  cidadeSlug,
}: LocalBusinessSchemaProps) {
  const coordinates: { [key: string]: { lat: number; lng: number } } = {
    "caxias-do-sul": { lat: -29.1634, lng: -51.1797 },
    "flores-da-cunha": { lat: -29.0269, lng: -51.1828 },
    "sao-marcos": { lat: -28.9739, lng: -51.0711 },
    "bento-goncalves": { lat: -29.1717, lng: -51.5186 },
    farroupilha: { lat: -29.2248, lng: -51.3474 },
  };

  const coord = coordinates[cidadeSlug] || coordinates["caxias-do-sul"];

  const schema = {
    "@context": "https://schema.org",
    "@type": "Attorney",
    "@id": `https://karinepaulinoadvocacia.com.br/atuacao/${cidadeSlug}#attorney`,
    name: "Dra. Karine Paulino - Advogada Trabalhista",
    alternateName: "Karine Paulino Advogada",
    description: `Advogada atuante em Direito do Trabalho em ${cidade}. OAB/RS 137.760. Atendimento presencial e online.`,
    url: `https://karinepaulinoadvocacia.com.br/atuacao/${cidadeSlug}`,
    image:
      "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
    logo: "https://karinepaulinoadvocacia.com.br/images/logo-tranparente-e-circular.webp",
    email: "advkarinecorreia@gmail.com",
    telephone: "+55-54-9214-3922",
    priceRange: "$$",
    areaServed: {
      "@type": "City",
      name: cidade,
      containedInPlace: {
        "@type": "State",
        name: "Rio Grande do Sul",
      },
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: cidade,
      addressRegion: "RS",
      addressCountry: "BR",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: coord.lat,
      longitude: coord.lng,
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "09:00",
        closes: "18:00",
      },
    ],
    sameAs: [
      "https://www.instagram.com/advkarinepaulino/",
      "https://www.linkedin.com/in/karine-alves-paulino-6062121b6/",
    ],
    knowsAbout: [
      "Direito do Trabalho",
      "Direito Trabalhista",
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
