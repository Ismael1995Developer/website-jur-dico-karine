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
  title: "Direito Previdenciário - Advogado atuante | Dra. Karine Paulino",
  description:
    "Atuante em Direito Previdenciário em Caxias do Sul: aposentadoria, auxílios, benefícios previdenciários, ações contra o INSS. Consulta via WhatsApp.",
  keywords: [
    "direito previdenciário Caxias do Sul",
    "aposentadoria",
    "INSS",
    "auxílio doença",
    "BPC LOAS",
    "benefícios previdenciários",
    "pensão por morte",
    "advogado previdenciário",
  ],
  canonical: "/servicos/previdenciario",
});

export default function PrevidenciarioPage() {
  const service = getServiceById("previdenciario");
  const faqs = getFAQsByCategory("previdenciario");

  if (!service) {
    return <div>Serviço não encontrado</div>;
  }

  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Previdenciário", url: "/servicos/previdenciario" },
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
                DIREITO PREVIDENCIÁRIO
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
                src="/images/Servicos/direito-previdenciario.webp"
                alt="Direito Previdenciário"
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
                Nossa Especialização
              </h3>
              <p className="text-gray-600 mb-6">
                No Direito Previdenciário, nossa experiência abrange todos os
                tipos de benefícios previdenciários, sempre buscando garantir os
                direitos dos nossos clientes junto ao INSS.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">1</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Análise de Contribuições
                    </h4>
                    <p className="text-gray-600">
                      Verificação completa do histórico contributivo
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">2</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Ações contra o INSS
                    </h4>
                    <p className="text-gray-600">
                      Processos para garantir seus direitos previdenciários
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">3</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Revisão de Benefícios
                    </h4>
                    <p className="text-gray-600">
                      Revisão de benefícios já concedidos
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="bg-primary w-6 h-6 rounded-full flex items-center justify-center mr-3 mt-1 flex-shrink-0">
                    <span className="text-white font-bold text-sm">4</span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Consultoria Jurídica
                    </h4>
                    <p className="text-gray-600">
                      Orientação sobre todos os tipos de benefícios
                    </p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Process Steps */}
      <section className="py-20 bg-neutral-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Como Funciona Nossa Atuação
            </h2>
            <p className="text-xl text-gray-600">
              Processo estruturado para garantir seus direitos previdenciários
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Análise do Caso
              </h3>
              <p className="text-gray-600">
                Verificamos sua situação e identificamos os benefícios devidos
              </p>
            </div>

            <div className="text-center">
              <div className="bg-primary text-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Documentação
              </h3>
              <p className="text-gray-600">
                Organizamos toda a documentação necessária para o processo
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
                Iniciamos o processo judicial contra o INSS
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
                Acompanhamos todo o processo até a concessão do benefício
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <FAQ
        faqs={faqs}
        title="Dúvidas Frequentes - Direito Previdenciário"
        description="Encontre respostas para as principais dúvidas sobre benefícios previdenciários"
      />

      {/* Links contextuais para o blog */}
      <ArtigosRecentes
        titulo="Artigos sobre Direito Previdenciário"
        categorias={CATEGORIAS_POR_AREA.previdenciario}
      />

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-primary-dark to-primary text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">
            Precisa de Ajuda com Benefícios Previdenciários?
          </h2>
          <p className="text-xl text-neutral-light mb-8">
            Agende sua consulta e descubra como podemos ajudá-lo a garantir seus
            direitos previdenciários junto ao INSS.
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
