import { Metadata } from "next";
import { env } from "@/config/env";

// Configurações de SEO centralizadas
export const defaultMetadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: {
    default:
      "Dra. Karine Paulino | Advogada atuante em Direito Trabalho e Família",
    template: "%s | Dra. Karine Paulino Advocacia",
  },
  description:
    "Advogada experiente em Direito do Trabalho, Família e Criminal. Atendimento humanizado e consultoria jurídica personalizada em Caxias do Sul-RS. OAB/RS 137.760 Consulte agora!",
  keywords: [
    "advogada",
    "direito do trabalho",
    "direito de família",
    "direito criminal",
    "direito previdenciário",
    "direito civil",
    "direito empresarial",
    "advogado caxias do sul",
    "advogado Bento Gonçalves",
    "advogado São Marcos",
    "advogado Flores da Cunha",
    "advogado Bom Princípio",
    "advogado São José do Norte",
    "advogado Viamão",
    "advogado Canoas",
    "advogado Novo Hamburgo",
    "advogado Gramado",
    "advogado Santa Maria",
    "advogado São Leopoldo",
    "advogado Pelotas",
    "advogado Santa Cruz do Sul",
    "advogado Jaguarão",
    "advogado rio grande do sul",
    "oab rs 137.760",
    "karine paulino",
    "advogado trabalhista",
    "advogado criminalista",
    "advogado de família",
    "consultoria jurídica",
    "assessoria jurídica",
    "advocacia preventiva",
    "direitos trabalhistas",
    "verbas rescisórias",
    "acidente de trabalho",
    "assédio moral",
    "divórcio",
    "guarda de filhos",
    "pensão alimentícia",
    "direitos previdenciários",
    "aposentadoria",
    "auxílio doença",
    "defesa criminal",
    "habeas corpus",
    "medidas protetivas",
  ],
  authors: [
    {
      name: "Dra. Karine Paulino",
      url: "https://karinepaulinoadvocacia.com.br",
    },
  ],
  creator: "Dra. Karine Paulino",
  publisher: "Dra. Karine Paulino",
  applicationName: "Dra. Karine Paulino - Advogada",
  generator: "Next.js",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: env.SITE_URL,
    languages: {
      "pt-BR": env.SITE_URL,
    },
  },
  openGraph: {
    title:
      "Dra. Karine Paulino | Advogada atuante em Direito Trabalho e Família",
    description:
      "Advogada experiente em Direito do Trabalho, Família e Criminal. Atendimento humanizado e consultoria jurídica personalizada. OAB/RS 137.760 ",
    url: env.SITE_URL,
    siteName: "Dra. Karine Paulino Advocacia",
    locale: "pt_BR",
    type: "website",
    countryName: "Brasil",
    images: [
      {
        url: `${env.SITE_URL}/images/social-share-1200x630.webp`,
        width: 1200,
        height: 630,
        alt: "Dra. Karine Paulino - Advogada Atuante | OAB/RS 137.760",
        type: "image/webp",
      },
      {
        url: `${env.SITE_URL}/images/foto-karine-home-page.jpeg`,
        width: 853,
        height: 1280,
        alt: "Dra. Karine Paulino - Advogada Atuante",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title:
      "Dra. Karine Paulino | Advogada atuante em Direito Trabalho e Família",
    description:
      "Advogada experiente em Direito do Trabalho, Família e Criminal. Atendimento humanizado. OAB/RS 137.760 Agende sua consulta!",
    images: [`${env.SITE_URL}/images/social-share-1200x630.webp`],
    creator: "@karinepaulino",
    site: "@karinepaulino",
  },
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: env.GOOGLE_SITE_VERIFICATION,
  },
  category: "Legal Services",
  classification: "Advocacia",
  other: {
    "geo.region": "BR-RS",
    "geo.placename": "Caxias do Sul",
    "geo.position": "-29.1634;-51.1796",
    ICBM: "-29.1634, -51.1796",
    "DC.title": "Dra. Karine Paulino - Advogada",
    "DC.creator": "Dra. Karine Paulino",
    "DC.subject":
      "Advocacia, Direito do Trabalho, Direito de Família, Direito Criminal",
    "DC.description":
      "Advogada atuante em Direito do Trabalho, Família e Criminal",
    "DC.publisher": "Dra. Karine Paulino",
    "DC.contributor": "Dra. Karine Paulino",
    "DC.date": "2024-01-15",
    "DC.type": "Service",
    "DC.format": "text/html",
    "DC.identifier": env.SITE_URL,
    "DC.source": env.SITE_URL,
    "DC.language": "pt-BR",
    "DC.relation": env.SITE_URL,
    "DC.coverage": "Brasil",
    "DC.rights": "© 2024 Dra. Karine Paulino. Todos os direitos reservados.",
  },
};

// Função para gerar metadata específica por página
export function generatePageMetadata({
  title,
  description,
  keywords = [],
  canonical,
  images,
  type = "website",
}: {
  title: string;
  description: string;
  keywords?: string[];
  canonical?: string;
  images?: Array<{
    url: string;
    width?: number;
    height?: number;
    alt: string;
    type?: string;
  }>;
  type?: "website" | "article" | "profile";
}): Metadata {
  const fullTitle = `${title} | Dra. Karine Paulino - Advogada`;
  const fullKeywords = [...defaultMetadata.keywords!, ...keywords];
  const fullImages = images || defaultMetadata.openGraph?.images;

  // Converter imagens para array de strings para Twitter
  const twitterImages = Array.isArray(fullImages)
    ? fullImages.map((img) => {
        if (typeof img === "string") return img;
        if (img instanceof URL) return img.toString();
        return "url" in img ? img.url : "";
      })
    : fullImages
      ? [
          typeof fullImages === "string"
            ? fullImages
            : fullImages instanceof URL
              ? fullImages.toString()
              : "url" in fullImages
                ? fullImages.url
                : "",
        ]
      : [];

  const urlPropria = canonical
    ? canonical.startsWith("http")
      ? canonical
      : `${env.SITE_URL}${canonical}`
    : env.SITE_URL;

  return {
    title: fullTitle,
    description,
    keywords: fullKeywords,
    authors: defaultMetadata.authors,
    creator: defaultMetadata.creator,
    publisher: defaultMetadata.publisher,
    applicationName: defaultMetadata.applicationName,
    generator: defaultMetadata.generator,
    referrer: defaultMetadata.referrer,
    formatDetection: defaultMetadata.formatDetection,
    alternates: {
      canonical: urlPropria,
      languages: defaultMetadata.alternates?.languages,
    },
    openGraph: {
      ...defaultMetadata.openGraph,
      // URL da própria página (o padrão aponta para a Home).
      url: urlPropria,
      title: fullTitle,
      description,
      type,
      images: fullImages,
    },
    twitter: {
      ...defaultMetadata.twitter,
      title: fullTitle,
      description,
      images: twitterImages,
    },
    robots: defaultMetadata.robots,
    verification: defaultMetadata.verification,
    category: defaultMetadata.category,
    classification: defaultMetadata.classification,
    other: defaultMetadata.other,
  };
}

// Metadata específicas para serviços
export const serviceMetadata = {
  trabalho: generatePageMetadata({
    title: "Direito do Trabalho | Defesa dos Seus Direitos Trabalhistas",
    description:
      "Atuante em Direito do Trabalho: Verbas rescisórias, acidentes de trabalho, assédio moral e consultoria empresarial. Atendimento personalizado em Caxias do Sul-RS OAB/RS 137.760",
    keywords: [
      "direito trabalhista",
      "acidente trabalho",
      "verbas rescisórias",
      "assédio moral",
      "consultoria empresarial",
      "advogada trabalhista",
      "rescisão contrato trabalho",
    ],
    canonical: "/servicos/trabalho",
    images: [
      {
        url: `${env.SITE_URL}/images/social-trabalhista-1200x630.webp`,
        width: 1200,
        height: 630,
        alt: "Direito do Trabalho - Dra. Karine Paulino",
      },
    ],
  }),

  familia: generatePageMetadata({
    title: "Direito de Família | Cuidando do Que Mais Importa",
    description:
      "Advogada sensível e experiente em Direito de Família: Divórcio, guarda compartilhada, pensão alimentícia e regulamentação de visitas. Atendimento humanizado OAB/RS 137.760",
    keywords: [
      "direito família",
      "divórcio",
      "guarda filhos",
      "pensão alimentícia",
      "regulamentação visitas",
      "advogada família",
      "guarda compartilhada",
      "divórcio consensual",
    ],
    canonical: "/servicos/familia",
    images: [
      {
        url: `${env.SITE_URL}/images/social-familia-1200x630.webp`,
        width: 1200,
        height: 630,
        alt: "Direito de Família - Dra. Karine Paulino",
      },
    ],
  }),

  criminal: generatePageMetadata({
    title: "Direito Criminal | Defesa Técnica e Estratégica",
    description:
      "Defesa criminal especializada: Habeas corpus, medidas protetivas, execução penal e recursos. Atuação ética e comprometida com seus direitos OAB/RS 137.760",
    keywords: [
      "direito criminal",
      "defesa criminal",
      "habeas corpus",
      "medidas protetivas",
      "execução penal",
      "advogada criminalista",
      "defesa técnica",
    ],
    canonical: "/servicos/penal",
    images: [
      {
        url: `${env.SITE_URL}/images/social-criminal-1200x630.webp`,
        width: 1200,
        height: 630,
        alt: "Direito Criminal - Dra. Karine Paulino",
      },
    ],
  }),

  previdenciario: generatePageMetadata({
    title: "Direito Previdenciário | Conquiste Seu Benefício",
    description:
      "Atuante em Direito Previdenciário: Aposentadorias, auxílio-doença, BPC/LOAS e ações contra o INSS. Experiência em processos previdenciários OAB/RS 137.760",
    keywords: [
      "direito previdenciário",
      "aposentadoria",
      "auxílio doença",
      "bpc loas",
      "ações inss",
      "advogada previdenciária",
      "benefício previdenciário",
    ],
    canonical: "/servicos/previdenciario",
  }),

  civil: generatePageMetadata({
    title: "Direito Civil | Soluções Jurídicas Personalizadas",
    description:
      "Atuante em Direito Civil: Cobrança de dívidas, indenizações por danos morais e materiais, negativação indevida. Consultoria e assessoria civil OAB/RS 137.760",
    keywords: [
      "direito civil",
      "cobrança dívidas",
      "indenização danos",
      "negativação indevida",
      "advogada cível",
      "danos morais",
      "responsabilidade civil",
    ],
    canonical: "/servicos/civel",
  }),

  empresarial: generatePageMetadata({
    title: "Direito Empresarial | Consultoria para Seu Negócio",
    description:
      "Atuante em Consultoria jurídica empresarial: Contratos, compliance, assessoria preventiva e contenciosa. Parceira estratégica do seu negócio OAB/RS 137.760",
    keywords: [
      "direito empresarial",
      "consultoria jurídica",
      "contratos empresariais",
      "compliance",
      "advogada empresarial",
      "assessoria empresas",
    ],
    canonical: "/servicos/empresarial",
  }),
};

// Metadata para páginas institucionais
export const institutionalMetadata = {
  quemSomos: generatePageMetadata({
    title: "Quem Somos | Conheça a Dra. Karine Paulino",
    description:
      "Advogada experiente e comprometida com a justiça. Atuante em Direito do Trabalho, Família e Criminal há mais de 3 anos. Atendimento humanizado em Caxias do Sul-RS OAB/RS 137.760",
    keywords: [
      "quem somos",
      "sobre",
      "experiência",
      "especialização",
      "missão",
      "visão",
      "advogada caxias do sul",
      "karine paulino",
    ],
    canonical: "/quem-somos",
  }),

  servicos: generatePageMetadata({
    title: "Nossos Serviços Jurídicos | Soluções Completas",
    description:
      "Serviços jurídicos atuantes: Direito do Trabalho, Família, Criminal, Previdenciário, Civil e Empresarial. Consultoria personalizada para cada situação OAB/RS 137.760",
    keywords: [
      "serviços",
      "advocacia",
      "consultoria jurídica",
      "assessoria jurídica",
      "advogada especialista",
      "serviços advocacia",
    ],
    canonical: "/servicos",
  }),

  contato: generatePageMetadata({
    title: "Contato | Agende Sua Consulta Jurídica Agora",
    description:
      "Fale conosco! Atendimento presencial em Caxias do Sul-RS e online via WhatsApp. Tire suas dúvidas e agende sua consulta jurídica OAB/RS 137.760",
    keywords: [
      "contato",
      "consulta",
      "agendamento",
      "atendimento",
      "whatsapp",
      "telefone advogada",
      "marcar consulta",
    ],
    canonical: "/contato",
  }),

  agendamento: generatePageMetadata({
    title: "Agendamento Online | Marque Sua Consulta",
    description:
      "⏰ Sistema de agendamento online facilitado. Escolha o melhor horário para sua consulta jurídica. Atendimento em Direito do Trabalho, Família e Criminal OAB/RS 137.760",
    keywords: [
      "agendamento",
      "consulta jurídica",
      "marcar consulta",
      "sistema agendamento",
      "agendamento online",
      "horários disponíveis",
    ],
    canonical: "/agendamento",
  }),

  blog: generatePageMetadata({
    title: "Blog Jurídico | Entenda Seus Direitos",
    description:
      "Artigos e informações jurídicas atualizadas sobre Direito do Trabalho, Família, Criminal e Previdenciário. Conteúdo esclarecedor e de qualidade OAB/RS 137.760",
    keywords: [
      "blog jurídico",
      "artigos jurídicos",
      "informações jurídicas",
      "atualizações",
      "direitos",
      "orientações jurídicas",
    ],
    canonical: "/blog",
  }),
};
