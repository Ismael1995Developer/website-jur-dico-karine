import { Metadata } from "next";
import Link from "next/link";
import { generateSEOMetadata } from "@/components/SEO";
import { CheckCircle, Clock, Shield } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Auxílio por Incapacidade Temporária - Dra. Karine Paulino | Caxias do Sul",
  description:
    "Solicitação e reestabelecimento de auxílio-doença para segurados temporariamente afastados por motivo de saúde ou acidente. Atendimento em Caxias do Sul.",
  keywords: [
    "auxílio doença",
    "incapacidade temporária",
    "INSS auxílio",
    "advogado previdenciário Caxias do Sul",
    "benefício por saúde",
  ],
  canonical: "/servicos/previdenciario/auxilio-doenca",
});

export default function AuxilioDoencaPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Previdenciário", url: "/servicos/previdenciario" },
    { name: "Auxílio-Doença", url: "/servicos/previdenciario/auxilio-doenca" },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Auxílio por Incapacidade Temporária
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Solicitação ou reestabelecimento de benefício para segurados
              temporariamente afastados por motivo de saúde ou acidente.
              Atendimento dedicado em Caxias do Sul.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/agendamento"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white text-primary px-8 py-4 rounded-lg font-bold hover:bg-neutral-light transition-all duration-200 text-center"
              >
                Consulta
              </Link>
              <Link
                href="https://wa.me/5551999999999"
                target="_blank"
                rel="noopener noreferrer"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-bold hover:bg-white hover:text-primary transition-all duration-200 text-center"
              >
                Falar no WhatsApp
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Content */}
            <div className="lg:col-span-2">
              <div className="prose prose-lg max-w-none">
                <h2 className="text-3xl font-bold text-primary-dark mb-6">
                  Auxílio-Doença: Proteção em Momentos Difíceis
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  O auxílio por incapacidade temporária, popularmente conhecido
                  como auxílio-doença, é um benefício previdenciário destinado a
                  trabalhadores que ficaram temporariamente incapazes para o
                  trabalho por motivo de doença ou acidente.
                </p>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Quando Tenho Direito ao Auxílio-Doença?
                </h3>
                <div className="bg-blue-50 border-l-4 border-blue-400 p-6 mb-8">
                  <div className="flex">
                    <Shield className="text-blue-400 mr-3 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-blue-800 mb-2">
                        Requisitos Básicos
                      </h4>
                      <ul className="text-blue-700 space-y-1">
                        <li>• Qualidade de segurado do INSS</li>
                        <li>• Carência mínima de 12 contribuições</li>
                        <li>• Incapacidade temporária comprovada</li>
                        <li>• Perícia médica do INSS</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Nossos Serviços
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Solicitação Inicial
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Análise da documentação</li>
                      <li>• Elaboração do pedido</li>
                      <li>• Agendamento da perícia</li>
                      <li>• Acompanhamento do processo</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Reestabelecimento
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Revisão de benefício negado</li>
                      <li>• Recursos administrativos</li>
                      <li>• Ação judicial se necessário</li>
                      <li>• Defesa em perícias</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Tipos de Auxílio-Doença
                </h3>
                <ul className="space-y-3 text-gray-700 mb-8">
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Auxílio-doença comum:</strong> Para doenças não
                      relacionadas ao trabalho
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Auxílio-acidente:</strong> Para acidentes de
                      qualquer natureza
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Auxílio-doença por acidente de trabalho:</strong>{" "}
                      Para acidentes ocorridos no trabalho
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Auxílio-doença por doença ocupacional:</strong>{" "}
                      Para doenças causadas pelo trabalho
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Documentação Necessária
                </h3>
                <div className="bg-gray-100 p-6 rounded-lg mb-8">
                  <ul className="space-y-2 text-gray-700">
                    <li>• Carteira de identidade e CPF</li>
                    <li>• Carteira de trabalho</li>
                    <li>• Comprovantes de contribuição</li>
                    <li>• Atestados médicos</li>
                    <li>• Exames médicos</li>
                    <li>• Relatórios médicos</li>
                    <li>• Receitas médicas</li>
                  </ul>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Processo de Solicitação
                </h3>
                <div className="space-y-4">
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      1
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Preparação da Documentação
                      </h4>
                      <p className="text-gray-700">
                        Coleta e organização de todos os documentos necessários
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Solicitação ao INSS
                      </h4>
                      <p className="text-gray-700">
                        Protocolo da solicitação através do Meu INSS ou
                        presencial
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Perícia Médica
                      </h4>
                      <p className="text-gray-700">
                        Acompanhamento na perícia médica do INSS
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      4
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Acompanhamento
                      </h4>
                      <p className="text-gray-700">
                        Monitoramento do processo até a concessão do benefício
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
                <h3 className="text-xl font-bold text-primary-dark mb-4">
                  Precisa de Auxílio-Doença?
                </h3>
                <p className="text-gray-700 mb-6">
                  Entre em contato para orientação sobre seu direito ao
                  benefício de incapacidade temporária.
                </p>
                <div className="space-y-4">
                  <Link
                    href="/agendamento"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block bg-primary text-white px-6 py-3 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
                  >
                    Consulta
                  </Link>
                  <Link
                    href="https://wa.me/5551999999999"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block bg-primary text-white px-6 py-3 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
                  >
                    Falar no WhatsApp
                  </Link>
                </div>
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <div className="flex items-center text-sm text-gray-600">
                    <Clock className="mr-2" />
                    <span>Resposta em até 24h</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-primary text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">
            Garanta Seu Auxílio-Doença
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            Não deixe que problemas burocráticos impeçam você de receber o
            benefício ao qual tem direito. Tenha assessoria especializada.
          </p>
          <Link
            href="/agendamento"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white text-primary px-8 py-4 rounded-lg font-bold hover:bg-neutral-light transition-all duration-200 inline-block"
          >
            Consultar Direitos
          </Link>
        </div>
      </section>
    </div>
  );
}
