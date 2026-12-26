import { Metadata } from "next";
import Image from "next/image";
import FAQ from "@/components/FAQ";
import { getServiceById } from "@/data/services";
import { getFAQsByCategory } from "@/data/faqs";
import { generateSEOMetadata } from "@/components/SEO";
import { ROTULO_AGENDAR } from "@/config/cta";
import Breadcrumbs from "@/components/Breadcrumbs";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

export const metadata: Metadata = generateSEOMetadata({
  title: "Direito de Família - Advogado Atuante | Dra. Karine Paulino",
  description:
    "Atuante em Direito de Família em Caxias do Sul: divórcios, pensão alimentícia, guarda de filhos, união estável. Consulta via WhatsApp.",
  keywords: [
    "direito família Caxias do Sul",
    "divórcio",
    "pensão alimentícia",
    "guarda filhos",
    "união estável",
    "inventário",
    "regulamentação visitas",
    "advogado família",
  ],
  canonical: "/servicos/familia",
});

export default function FamiliaPage() {
  const service = getServiceById("familia");
  const faqs = getFAQsByCategory("familia");

  if (!service) {
    return <div>Serviço não encontrado</div>;
  }

  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito de Família", url: "/servicos/familia" },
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
                Direito de Família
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
                src="/images/Servicos/Bolsa-familia.webp"
                alt="Família representando o Direito de Família"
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
                Nossa Abordagem
              </h3>
              <p className="text-gray-600 mb-6">
                No Direito de Família, priorizamos a resolução pacífica de
                conflitos, sempre buscando o melhor interesse da família e,
                especialmente, das crianças.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">1</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Mediação Familiar
                    </h4>
                    <p className="text-gray-600">
                      Resolução consensual de conflitos
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">2</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Atendimento Humanizado
                    </h4>
                    <p className="text-gray-600">
                      Compreensão e empatia em cada caso
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">3</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Foco no Bem-Estar
                    </h4>
                    <p className="text-gray-600">
                      Prioridade ao bem-estar da família
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">4</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Confidencialidade
                    </h4>
                    <p className="text-gray-600">
                      Total sigilo sobre questões familiares
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Process Steps */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Como Funciona Nosso Atendimento
            </h2>
            <p className="text-xl text-gray-600">
              Processo cuidadoso e humanizado para questões familiares
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Acolhimento
              </h3>
              <p className="text-gray-600">
                Escutamos sua história com empatia e compreensão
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
                Avaliamos a situação e as melhores opções para sua família
              </p>
            </div>

            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Estratégia
              </h3>
              <p className="text-gray-600">
                Desenvolvemos a melhor estratégia para resolver sua questão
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
                Acompanhamos todo o processo com cuidado e atenção
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <FAQ
        faqs={faqs}
        title="Dúvidas Frequentes - Direito de Família"
        description="Encontre respostas para as principais dúvidas sobre questões familiares"
      />

      {/* Links contextuais para o blog */}
      <ArtigosRecentes
        titulo="Artigos sobre Direito de Família"
        categorias={CATEGORIAS_POR_AREA.familia}
      />

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-primary-dark to-primary text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">
            Precisa de Ajuda com Questões Familiares?
          </h2>
          <p className="text-xl text-neutral-light mb-8">
            Agende sua consulta e descubra como podemos ajudá-lo a resolver suas
            questões familiares de forma pacífica e eficaz.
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
