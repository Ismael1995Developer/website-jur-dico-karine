import type { Metadata } from "next";
import { SITE_URL, SOCIAL_IMAGE } from "@/data/escritorio";

const NOME_DO_SITE = "Dra. Karine Paulino - Advogada";

/** Imagens sociais 1200x630 por área (as demais usam SOCIAL_IMAGE). */
export const IMAGEM_SOCIAL_POR_AREA = {
  trabalho: "/images/social-trabalhista-1200x630.webp",
  familia: "/images/social-familia-1200x630.webp",
  penal: "/images/social-criminal-1200x630.webp",
} as const;

type MetadadosBase = Metadata & { title: string; description: string };

/**
 * Metadados com URL própria: canonical e og:url da própria página (sem
 * herdar a Home do layout raiz), imagem social padrão e cartão do Twitter.
 *
 * O Next.js substitui (não mescla) `openGraph` e `alternates` do layout
 * quando a página define os seus; por isso tudo é montado aqui, a partir
 * do caminho da página.
 */
export function metadadosDePagina(
  caminho: string,
  base: MetadadosBase,
  imagem: string = SOCIAL_IMAGE.path,
): Metadata {
  if (!caminho.startsWith("/")) {
    throw new Error(`Caminho deve começar com "/": ${caminho}`);
  }
  const url = `${SITE_URL}${caminho === "/" ? "" : caminho}`;
  const urlImagem = `${SITE_URL}${imagem}`;
  const { title, description } = base;

  return {
    ...base,
    alternates: { ...base.alternates, canonical: url },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: NOME_DO_SITE,
      title,
      description,
      images: [{ url: urlImagem, width: 1200, height: 630, alt: title }],
      ...base.openGraph,
      url,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [urlImagem],
      ...base.twitter,
    },
  };
}
