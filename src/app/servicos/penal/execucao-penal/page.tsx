import { Metadata } from "next";
import Link from "next/link";
import { generateSEOMetadata } from "@/components/SEO";
import { CheckCircle, Clock, Shield } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title: "Execução Penal - Dra. Karine Paulino | Caxias do Sul",
  description:
    "Acompanhamento e defesa em todas as fases da execução da pena. Garantia dos direitos do preso e cumprimento da legislação penal. Advogado atuante em Caxias do Sul.",
  keywords: [
    "execução penal",
    "direitos do preso",
    "progressão de regime",
    "advogado penal Caxias do Sul",
    "sursis livramento",
  ],
  canonical: "/servicos/penal/execucao-penal",
});

export default function ExecucaoPenalPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Penal", url: "/servicos/penal" },
    { name: "Execução Penal", url: "/servicos/penal/execucao-penal" },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Execução Penal
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Acompanhamento e defesa especializada em todas as fases da
              execução da pena, garantindo os direitos do preso e o cumprimento
              correto da legislação penal vigente.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/agendamento"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-primary text-white px-8 py-4 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
              >
                Agendar Consulta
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
                  Defesa na Execução Penal
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  A execução penal é uma fase crucial do processo criminal, onde
                  os direitos fundamentais do preso devem ser respeitados.
                  Oferecemos defesa especializada para garantir que a pena seja
                  cumprida de acordo com a lei e que todos os direitos do
                  condenado sejam preservados.
                </p>

                <div className="bg-blue-50 border-l-4 border-blue-400 p-6 mb-8">
                  <div className="flex">
                    <Shield className="text-blue-400 mr-3 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-blue-800 mb-2">
                        Direitos Fundamentais do Preso
                      </h4>
                      <ul className="text-blue-700 space-y-1">
                        <li>• Dignidade e integridade física</li>
                        <li>• Acesso à assistência jurídica</li>
                        <li>• Progressão de regime</li>
                        <li>• Remição da pena</li>
                        <li>• Livramento condicional</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Nossos Serviços na Execução
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Progressão de Regime
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Fechado para semiaberto</li>
                      <li>• Semiaberto para aberto</li>
                      <li>• Cálculo do tempo necessário</li>
                      <li>• Cumprimento dos requisitos</li>
                      <li>• Recursos contra negativas</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Livramento Condicional
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Análise dos requisitos</li>
                      <li>• Pedido de livramento</li>
                      <li>• Acompanhamento processual</li>
                      <li>• Defesa em audiências</li>
                      <li>• Recursos administrativos</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Outros Serviços
                </h3>
                <ul className="space-y-3 text-gray-700 mb-8">
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Remição da pena:</strong> Redução por trabalho ou
                      estudo
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Sursis:</strong> Suspensão condicional da pena
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Detração:</strong> Desconto de prisão provisória
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Unificação de penas:</strong> Soma de condenações
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Revisão de pena:</strong> Correção de cálculos
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Defesa em faltas disciplinares:</strong> Proteção
                      contra punições indevidas
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Requisitos para Progressão
                </h3>
                <div className="space-y-4 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="font-bold text-primary-dark mb-2">
                      Fechado para Semiaberto
                    </h4>
                    <ul className="text-gray-700 space-y-1">
                      <li>• Cumprimento de 1/6 da pena</li>
                      <li>• Bom comportamento</li>
                      <li>• Aptidão para o trabalho</li>
                    </ul>
                  </div>
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="font-bold text-primary-dark mb-2">
                      Semiaberto para Aberto
                    </h4>
                    <ul className="text-gray-700 space-y-1">
                      <li>• Cumprimento de 1/6 da pena no semiaberto</li>
                      <li>• Bom comportamento</li>
                      <li>• Aptidão para o trabalho</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Processo de Atuação
                </h3>
                <div className="space-y-4">
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      1
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Análise do Caso
                      </h4>
                      <p className="text-gray-700">
                        Estudo detalhado da sentença e da situação atual do
                        preso
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Verificação de Requisitos
                      </h4>
                      <p className="text-gray-700">
                        Análise dos requisitos para progressão ou livramento
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Petição Judicial
                      </h4>
                      <p className="text-gray-700">
                        Elaboração e protocolo da petição com fundamentos
                        jurídicos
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
                        Monitoramento do processo e defesa em audiências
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
                  Precisa de Defesa na Execução?
                </h3>
                <p className="text-gray-700 mb-6">
                  Entre em contato para assessoria especializada em execução
                  penal e garantia dos direitos do preso.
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
                    <span>Atendimento dedicado</span>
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
            Garanta os Direitos na Execução
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            A execução penal deve respeitar os direitos fundamentais do preso.
            Tenha defesa especializada ao seu lado.
          </p>
          <Link
            href="/agendamento"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-primary text-white px-8 py-4 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 inline-block"
          >
            Consultar Direitos
          </Link>
        </div>
      </section>
    </div>
  );
}
