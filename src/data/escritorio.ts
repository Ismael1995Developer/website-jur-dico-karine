/**
 * Dados institucionais do escritório — fonte ÚNICA para os dados estruturados
 * (JSON-LD) e para os textos que repetem endereço, horário e perfis.
 *
 * Mantenha estes valores iguais ao que está visível no site (rodapé e página
 * de contato) e ao Perfil da Empresa no Google: dados divergentes entre o
 * schema e a página fazem o Google descartar o markup.
 */

export const SITE_URL = "https://karinepaulinoadvocacia.com.br";

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const PERSON_ID = `${SITE_URL}/#person`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const OAB = "OAB/RS 137.760";

/**
 * Formação acadêmica da Dra. Karine (cursos concluídos). Fonte única para
 * Home, /quem-somos, blog e dados estruturados: ao mudar, mude só aqui.
 * Texto informativo, sem título de especialista (Provimento 205/2021).
 */
export const FORMACAO = {
  graduacao: "Direito",
  instituicaoGraduacao: "Faculdade da Serra Gaúcha (FSG)",
  posGraduacoes: [
    "Direito e Processo do Trabalho",
    "Acidente do Trabalho e Doenças Ocupacionais",
  ],
} as const;

/** Ex.: "Pós-graduada em Direito e Processo do Trabalho e em Acidente do Trabalho e Doenças Ocupacionais". */
export const FORMACAO_POS_TEXTO = `Pós-graduada em ${FORMACAO.posGraduacoes.join(" e em ")}`;

/** Linha curta para cartões e assinaturas. */
export const LINHA_CREDENCIAIS = `Advogada (${OAB}) · ${FORMACAO_POS_TEXTO}`;

/** Sede física: o único endereço presencial do escritório. */
export const OFFICE_ADDRESS = {
  "@type": "PostalAddress",
  streetAddress: "Rua Marquês do Herval, 1439, Sala 303 - Centro",
  addressLocality: "Caxias do Sul",
  addressRegion: "RS",
  postalCode: "95020-261",
  addressCountry: "BR",
} as const;

/** Endereço da sede em texto corrido, para exibir na página. */
export const OFFICE_ADDRESS_TEXT =
  "Rua Marquês do Herval, 1439, sala 303 - Centro, Caxias do Sul/RS";

export const OFFICE_GEO = {
  "@type": "GeoCoordinates",
  latitude: -29.1634,
  longitude: -51.1797,
} as const;

/** Horário de atendimento (texto do site em config/horario.ts). */
export const OPENING_HOURS = [
  {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday"],
    opens: "09:00",
    closes: "18:00",
  },
  {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Friday"],
    opens: "09:00",
    closes: "17:00",
  },
] as const;

/** Perfis oficiais (os mesmos linkados no rodapé). */
export const SAME_AS = [
  "https://www.instagram.com/advkarinepaulino/",
  "https://www.linkedin.com/in/karine-alves-paulino-6062121b6/",
] as const;

export const TELEPHONE = "+55-54-99214-3922";
export const EMAIL = "advkarinecorreia@gmail.com";

/** Logo quadrado em PNG (formato aceito pelo Google para logo/favicon). */
export const LOGO = {
  path: "/icon-512.png",
  width: 512,
  height: 512,
} as const;

/** Imagem social 1200x630 (Open Graph, Twitter e primaryImageOfPage). */
export const SOCIAL_IMAGE = {
  path: "/images/og-karine-trabalhista.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
} as const;

/** Foto profissional da Dra. Karine (conteúdo das páginas). */
export const FOTO_KARINE = {
  path: "/images/foto-karine-home-page.jpeg",
  width: 853,
  height: 1280,
} as const;

/** Segundo retrato profissional (seção "Sobre" da Home). */
export const FOTO_KARINE_SOBRE = {
  path: "/images/foto-aboout-hero.webp",
  width: 853,
  height: 1280,
} as const;

/** Ano em que a Dra. Karine começou na advocacia (texto "advogada desde 2022"). */
export const ANO_INICIO_ADVOCACIA = 2022;

/** Abertura do escritório em Caxias do Sul (março de 2024). */
export const ESCRITORIO_ABERTURA = {
  iso: "2024-03",
  texto: "março de 2024",
} as const;

export const absoluteUrl = (path: string) => `${SITE_URL}${path}`;

/** ImageObject da imagem social, para `primaryImageOfPage` e `image`. */
export const socialImageObject = () => ({
  "@type": "ImageObject",
  url: absoluteUrl(SOCIAL_IMAGE.path),
  width: SOCIAL_IMAGE.width,
  height: SOCIAL_IMAGE.height,
});
