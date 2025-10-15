import type { Metadata } from "next";
import CidadeTemplate from "@/components/pages/CidadeTemplate";
import { cidadesData } from "@/data/cidades";

const cidadeInfo = cidadesData["sao-marcos"];

export const metadata: Metadata = {
  title: `${cidadeInfo.titulo} | Dra. Karine Paulino OAB/RS 137.760`,
  description: cidadeInfo.descricao,
  keywords: cidadeInfo.keywords,
  alternates: {
    canonical: "https://karinepaulinoadvocacia.com.br/atuacao/sao-marcos",
  },
  openGraph: {
    title: `${cidadeInfo.titulo} | Dra. Karine Paulino`,
    description: cidadeInfo.descricao,
    url: "https://karinepaulinoadvocacia.com.br/atuacao/sao-marcos",
    type: "website",
    locale: "pt_BR",
  },
};

export default function SaoMarcosPage() {
  return <CidadeTemplate cidade={cidadeInfo} slug="sao-marcos" />;
}
