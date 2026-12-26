import type { Metadata } from "next";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina("/politicas/etica-oab", {
  title: "Advocacia Ética Conforme OAB - Dra. Karine Paulino",
  description:
    "Compromisso com a ética profissional conforme regulamentação da OAB - Dra. Karine Paulino Advogada.",
});

export default function EthicsOAB() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">
          Advocacia Ética Conforme OAB
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-gray-600 mb-6">
            A Dra. Karine Paulino, OAB/RS 137.760, compromete-se a exercer a
            advocacia com total observância aos princípios éticos e às normas
            estabelecidas pela Ordem dos Advogados do Brasil (OAB).
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Compromisso Ético
          </h2>
          <p className="text-gray-600 mb-6">
            Nossa prática jurídica é pautada pelos mais altos padrões éticos,
            respeitando integralmente o Código de Ética e Disciplina da OAB e
            demais normas regulamentadoras da profissão.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Princípios Fundamentais
          </h2>
          <ul className="list-disc pl-6 text-gray-600 mb-6">
            <li>Independência e autonomia profissional</li>
            <li>Sigilo profissional absoluto</li>
            <li>Diligência e competência técnica</li>
            <li>Honestidade e transparência</li>
            <li>Respeito aos direitos fundamentais</li>
            <li>Defesa intransigente da justiça</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Transparência nos Serviços
          </h2>
          <p className="text-gray-600 mb-6">
            Todos os nossos serviços são prestados com total transparência,
            informando claramente sobre honorários, prazos e possibilidades de
            sucesso dos casos.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Sigilo Profissional
          </h2>
          <p className="text-gray-600 mb-6">
            Garantimos o sigilo absoluto de todas as informações confiadas por
            nossos clientes, conforme estabelecido no Estatuto da OAB e na
            legislação vigente.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">Contato</h2>
          <p className="text-gray-600 mb-6">
            Para mais informações sobre nosso compromisso ético, entre em
            contato conosco através do email: advkarinecorreia@gmail.com
          </p>
        </div>
      </div>
    </div>
  );
}
