import type { Metadata } from "next";
import CidadeTemplate from "@/components/pages/CidadeTemplate";
import { cidadesData } from "@/data/cidades";
import { SOCIAL_IMAGE } from "@/data/escritorio";
import { env } from "@/config/env";

const cidadeInfo = cidadesData["sao-sebastiao-do-cai"];
const url = `${env.SITE_URL}/atuacao/sao-sebastiao-do-cai`;
const socialImage = `${env.SITE_URL}${SOCIAL_IMAGE.path}`;

export const metadata: Metadata = {
  title: cidadeInfo.tituloSeo,
  description: cidadeInfo.descricao,
  keywords: cidadeInfo.keywords,
  alternates: {
    canonical: url,
  },
  openGraph: {
    title: cidadeInfo.tituloSeo,
    description: cidadeInfo.descricao,
    url,
    siteName: "Dra. Karine Paulino Advogada",
    type: "website",
    locale: "pt_BR",
    images: [
      {
        url: socialImage,
        width: SOCIAL_IMAGE.width,
        height: SOCIAL_IMAGE.height,
        type: SOCIAL_IMAGE.type,
        alt: `Dra. Karine Paulino, advogada trabalhista com atendimento para ${cidadeInfo.nome}/RS`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: cidadeInfo.tituloSeo,
    description: cidadeInfo.descricao,
    images: [socialImage],
  },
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
  other: {
    "geo.region": "BR-RS",
    "geo.placename": cidadeInfo.nome,
  },
};

export default function SaoSebastiaoDoCaiPage() {
  return <CidadeTemplate cidade={cidadeInfo} slug="sao-sebastiao-do-cai" />;
}
