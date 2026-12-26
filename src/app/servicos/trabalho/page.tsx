import { Metadata } from "next";
import Image from "next/image";
import FAQ from "@/components/FAQ";
import Breadcrumbs from "@/components/Breadcrumbs";
import { getServiceById } from "@/data/services";
import { getFAQsByCategory } from "@/data/faqs";
import { generateSEOMetadata } from "@/components/SEO";
import { ROTULO_AGENDAR } from "@/config/cta";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

export const metadata: Metadata = generateSEOMetadata({
  title: "Direito do Trabalho - Advogado atuante | Dra. Karine Paulino",
  description:
    "Atuante em Direito do Trabalho em Caxias do Sul: rescisões, verbas rescisórias, acidentes de trabalho, assédio moral e sexual. Consulta via WhatsApp.",
  keywords: [
    "direito trabalhista Caxias do Sul",
    "direito trabalhista são Marcos",
    "advogado trabalhista são Marcos",
    "advogado trabalhista caxias do sul",
    "advogado trabalhista bento gonçalves",
    "advogado trabalhista flores da cunha",
    "rescisão trabalhista",
    "verbas rescisórias",
    "acidente trabalho",
    "assédio moral trabalho",
    "FGTS",
    "horas extras",
    "advogado trabalhista",
  ],
  canonical: "/servicos/trabalho",
});

export default function TrabalhoPage() {
  const service = getServiceById("trabalho");
  const faqs = getFAQsByCategory("trabalho");

  if (!service) {
    return <div>Serviço não encontrado</div>;
  }

  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
  ];

  return (
    <div className="min-h-screen bg-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold mb-6">
                Direito do Trabalho
              </h1>
              <p className="text-xl text-neutral-light mb-8">
                {service.longDescription}
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <a
                  href="/agendamento"
                  className="bg-white text-primary-dark px-8 py-4 rounded-lg text-lg font-semibold hover:bg-gray-100 transition-colors duration-200 text-center border-2 border-white shadow-lg"
                >
                  {ROTULO_AGENDAR}
                </a>
              </div>
            </div>
            <div className="relative">
              <Image
                src="/images/Servicos/Servico-trabalhador.webp"
                alt="Profissional representando o trabalhador brasileiro"
                width={500}
                height={400}
                className="w-full h-auto rounded-2xl shadow-xl object-cover"
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* Services Details */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-6">
                Principais Serviços
              </h2>
              <div className="space-y-4">
                {service.features.map((feature, index) => (
                  <div key={index} className="flex items-start">
                    <div className="bg-green-100 w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                      <svg
                        className="w-4 h-4 text-green-600"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                    <p className="text-lg text-gray-700">{feature}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gray-50 p-8 rounded-2xl">
              <h3 className="text-2xl font-bold text-gray-900 mb-4">
                Como Atuamos
              </h3>
              <ul className="space-y-4">
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">1</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Honorários Transparentes
                    </h4>
                    <p className="text-gray-600">
                      Valores combinados por escrito, conforme a tabela da
                      OAB/RS
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">2</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      3+ Anos de Experiência
                    </h4>
                    <p className="text-gray-600">
                      Atuação contínua em Direito do Trabalho
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">3</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">Consulta</h4>
                    <p className="text-gray-600">
                      Consulta para avaliação do seu caso
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">4</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Atendimento Personalizado
                    </h4>
                    <p className="text-gray-600">
                      Cada caso é único e tratado individualmente
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Calculator Section */}
      <section className="py-20 bg-neutral-cream">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">
            Calculadora de Verbas Rescisórias
          </h2>
          <p className="text-xl text-gray-600 mb-8">
            Calcule rapidamente suas verbas rescisórias de forma gratuita
          </p>
          <div className="bg-white p-8 rounded-2xl shadow-lg">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Salário Atual
                </label>
                <input
                  type="number"
                  placeholder="R$ 0,00"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tempo de Trabalho (anos)
                </label>
                <input
                  type="number"
                  placeholder="0"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>
            </div>
            <button className="bg-primary text-white px-8 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200">
              Calcular Verbas
            </button>
            <p className="text-sm text-gray-500 mt-4">
              * Este cálculo é apenas estimativo. Para um cálculo preciso,
              agende uma consulta.
            </p>
          </div>
        </div>
      </section>

      {/* Process Steps */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Como Funciona Nosso Atendimento
            </h2>
            <p className="text-xl text-gray-600">
              Processo simples e transparente para resolver seu caso
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Consulta
              </h3>
              <p className="text-gray-600">
                Agende sua consulta inicial para avaliarmos seu caso
              </p>
            </div>

            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Análise do Caso
              </h3>
              <p className="text-gray-600">
                Analisamos todos os documentos e definimos a melhor estratégia
              </p>
            </div>

            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Ação Judicial
              </h3>
              <p className="text-gray-600">
                Iniciamos o processo judicial com toda a documentação necessária
              </p>
            </div>

            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                4
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Acompanhamento
              </h3>
              <p className="text-gray-600">
                Acompanhamos todo o processo e mantemos você informado
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <FAQ
        faqs={faqs}
        title="Dúvidas Frequentes - Direito do Trabalho"
        description="Encontre respostas para as principais dúvidas sobre direitos trabalhistas"
      />

      {/* Links contextuais para o blog */}
      <ArtigosRecentes
        titulo="Artigos sobre Direito do Trabalho"
        categorias={CATEGORIAS_POR_AREA.trabalho}
      />

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-primary-dark to-primary text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">
            Precisa de Ajuda com Seus Direitos Trabalhistas?
          </h2>
          <p className="text-xl text-neutral-light mb-8">
            Agende sua consulta e descubra como podemos ajudá-lo a recuperar
            seus direitos trabalhistas.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="/agendamento"
              className="bg-white text-primary-dark px-8 py-4 rounded-lg text-lg font-semibold hover:bg-gray-100 transition-colors duration-200 border-2 border-white shadow-lg"
            >
              Agendar atendimento
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
