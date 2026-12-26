import type { Metadata } from "next";
import CidadeTemplate, {
  type CidadeInfo,
} from "@/components/pages/CidadeTemplate";
import { SOCIAL_IMAGE } from "@/data/escritorio";
import { env } from "@/config/env";

const TITLE = "Advocacia Trabalhista em Caxias do Sul/RS | Dra. Karine Paulino";
const DESCRIPTION =
  "Direito do Trabalho em Caxias do Sul: rescisão, verbas rescisórias, horas extras e acidente de trabalho. Atendimento presencial e online. OAB/RS 137.760.";
const URL = `${env.SITE_URL}/atuacao/caxias-do-sul`;
const SOCIAL = `${env.SITE_URL}${SOCIAL_IMAGE.path}`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "advogado trabalhista caxias do sul",
    "advogada trabalhista caxias do sul",
    "advogados trabalhistas caxias do sul",
    "advogado direito do trabalho caxias do sul",
    "advogada direito trabalhista caxias do sul",
    "escritório advocacia trabalhista caxias do sul",
    "advogado rescisão trabalhista caxias do sul",
    "advogado verbas rescisórias caxias do sul",
    "advogado trabalhista serra gaúcha",
    "advogado acidente de trabalho caxias do sul",
    "advogado horas extras caxias do sul",
    "advogado assédio moral caxias do sul",
    "advogado fgts caxias do sul",
  ],
  alternates: {
    canonical: URL,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: URL,
    siteName: "Dra. Karine Paulino Advogada",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: SOCIAL,
        width: SOCIAL_IMAGE.width,
        height: SOCIAL_IMAGE.height,
        type: SOCIAL_IMAGE.type,
        alt: "Dra. Karine Paulino, advogada trabalhista em Caxias do Sul/RS",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [SOCIAL],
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
};

// Caxias do Sul é a sede: usa o mesmo modelo das outras cidades, com o
// texto próprio da cidade (o modelo trata a sede como presencial e online).
const CAXIAS: CidadeInfo = {
  nome: "Caxias do Sul",
  nomeCompleto: "Caxias do Sul - RS",
  titulo: "Advogada Trabalhista em Caxias do Sul",
  tituloSeo: TITLE,
  descricao: DESCRIPTION,
  regiao: "Serra Gaúcha",
  setores: [
    "Metalúrgica",
    "Automotivo",
    "Comércio",
    "Serviços",
    "Construção Civil",
    "Transportes e Logística",
  ],
  contexto:
    "Caxias do Sul é um dos principais polos industriais e comerciais do Rio Grande do Sul, com forte presença de metalúrgicas, empresas automotivas e comércio diversificado. Com um mercado de trabalho dinâmico, questões trabalhistas são comuns, desde rescisões contratuais até direitos trabalhistas não reconhecidos. A atuação em Caxias do Sul abrange o Direito do Trabalho para trabalhadores e empresas da região, com escritório no Centro da cidade e atendimento online.",
};

export default function CaxiasDoSulPage() {
  return <CidadeTemplate cidade={CAXIAS} slug="caxias-do-sul" />;
}
