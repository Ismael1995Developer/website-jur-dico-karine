import { Metadata } from "next";
import Link from "next/link";
import { generateSEOMetadata } from "@/components/SEO";
import { CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { ROTULO_AGENDAR } from "@/config/cta";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Assédio Moral e Sexual no Trabalho - Dra. Karine Paulino | Caxias do Sul",
  description:
    "Atuação em ações que envolvem assédio moral e sexual no ambiente de trabalho. Indenização e medidas protetivas para vítimas em Caxias do Sul.",
  keywords: [
    "assédio moral trabalho",
    "assédio sexual trabalho",
    "advogado trabalhista Caxias do Sul",
    "indenização assédio",
    "medidas protetivas",
  ],
  canonical: "/servicos/trabalho/assedio",
});

export default function AssedioPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    { name: "Assédio", url: "/servicos/trabalho/assedio" },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Assédio Moral e Sexual no Trabalho
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Atuação em ações que envolvem humilhações, constrangimentos ou
              abusos no ambiente de trabalho, com pedido de indenização e
              medidas protetivas para vítimas.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/agendamento"
                className="bg-white text-primary px-8 py-4 rounded-lg font-bold hover:bg-neutral-light transition-all duration-200 text-center"
              >
                {ROTULO_AGENDAR}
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
                  Combate ao Assédio no Ambiente de Trabalho
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  O assédio moral e sexual no trabalho são práticas que violam a
                  dignidade e a integridade dos trabalhadores. Atuamos na defesa
                  das vítimas, buscando reparação dos danos sofridos e medidas
                  para prevenir novas ocorrências.
                </p>

                <div className="bg-red-50 border-l-4 border-red-400 p-6 mb-8">
                  <div className="flex">
                    <AlertTriangle className="text-red-400 mr-3 mt-1" />
                    <div>
                      <h3 className="text-lg font-bold text-red-800 mb-2">
                        Importante
                      </h3>
                      <p className="text-red-700">
                        Se você está sofrendo assédio no trabalho, procure ajuda
                        imediatamente. Documente todas as ocorrências e entre em
                        contato conosco para proteção jurídica.
                      </p>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Tipos de Assédio que Atendemos
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Assédio Moral
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Humilhações constantes</li>
                      <li>• Sobrecarga de trabalho</li>
                      <li>• Isolamento do funcionário</li>
                      <li>• Exigências impossíveis</li>
                      <li>• Comentários depreciativos</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Assédio Sexual
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Cantadas e insinuações</li>
                      <li>• Toques indesejados</li>
                      <li>• Convites inadequados</li>
                      <li>• Comentários de cunho sexual</li>
                      <li>• Perseguição</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Nossos Serviços
                </h3>
                <ul className="space-y-3 text-gray-700 mb-8">
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Defesa jurídica completa:</strong> Representação
                      em processos administrativos e judiciais
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Pedido de indenização:</strong> Danos morais e
                      materiais decorrentes do assédio
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Medidas protetivas:</strong> Proteção imediata
                      contra novas agressões
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Orientação psicológica:</strong> Encaminhamento
                      para profissionais habilitados
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Acompanhamento:</strong> Suporte durante todo o
                      processo
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Como Proceder
                </h3>
                <div className="space-y-4">
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      1
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Documente Tudo
                      </h4>
                      <p className="text-gray-700">
                        Registre datas, horários, locais e testemunhas das
                        ocorrências de assédio
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Busque Ajuda Imediata
                      </h4>
                      <p className="text-gray-700">
                        Entre em contato conosco para proteção jurídica urgente
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Defesa Jurídica
                      </h4>
                      <p className="text-gray-700">
                        Acompanhamento completo do processo com foco na
                        reparação dos danos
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
                  Sofrendo Assédio?
                </h3>
                <p className="text-gray-700 mb-6">
                  Não sofra calado. Busque orientação jurídica para proteger
                  seus direitos.
                </p>
                <div className="space-y-4">
                  <Link
                    href="/agendamento"
                    className="block bg-primary text-white px-6 py-3 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
                  >
                    Agendar atendimento
                  </Link>
                </div>
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <div className="flex items-center text-sm text-gray-600">
                    <Clock className="mr-2" />
                    <span>Atendimento prioritário</span>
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
            Não Aceite Assédio no Trabalho
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            Você tem direitos. Busque orientação jurídica para combater o
            assédio e garantir sua dignidade no ambiente de trabalho.
          </p>
          <Link
            href="/agendamento"
            className="bg-white text-primary px-8 py-4 rounded-lg font-bold hover:bg-neutral-light transition-all duration-200 inline-block"
          >
            Agendar atendimento
          </Link>
        </div>
      </section>
    </div>
  );
}
