import type { Metadata } from "next";
import CidadeTemplate from "@/components/pages/CidadeTemplate";
import { cidadesData } from "@/data/cidades";

const cidadeInfo = cidadesData["bento-goncalves"];

export const metadata: Metadata = {
  title: `${cidadeInfo.titulo} | Dra. Karine Paulino OAB/RS 137.760`,
  description: cidadeInfo.descricao,
  keywords: cidadeInfo.keywords,
  alternates: {
    canonical: "https://karinepaulinoadvocacia.com.br/atuacao/bento-goncalves",
  },
  openGraph: {
    title: `${cidadeInfo.titulo} | Dra. Karine Paulino`,
    description: cidadeInfo.descricao,
    url: "https://karinepaulinoadvocacia.com.br/atuacao/bento-goncalves",
    type: "website",
    locale: "pt_BR",
  },
};

export default function BentoGoncalvesPage() {
  return <CidadeTemplate cidade={cidadeInfo} slug="bento-goncalves" />;
}
