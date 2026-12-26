import { Metadata } from "next";
import { generateSEOMetadata } from "@/components/SEO";
import { AgendarConsultaButton } from "@/components/ui/buttons";
import { CheckCircle, Clock } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Elaboração e Rescisão Contratual - Dra. Karine Paulino | Caxias do Sul",
  description:
    "Assessoria jurídica na criação de contratos personalizados e na rescisão segura de acordos trabalhistas. Prevenção de conflitos e proteção de direitos em Caxias do Sul.",
  keywords: [
    "contratos trabalhistas",
    "rescisão contratual",
    "advogado trabalhista Caxias do Sul",
    "elaboração de contratos",
    "direito do trabalho",
  ],
  canonical: "/servicos/trabalho/contratos",
});

export default function ContratosPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    { name: "Contratos", url: "/servicos/trabalho/contratos" },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Elaboração e Rescisão Contratual
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Assessoria jurídica na criação de contratos personalizados e na
              rescisão segura de acordos trabalhistas, prevenindo conflitos e
              protegendo direitos das partes envolvidas.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <AgendarConsultaButton variant="secondary" />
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
                  Contratos Personalizados e Rescisões Seguras
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  Oferecemos assessoria completa na elaboração de contratos
                  trabalhistas personalizados e na rescisão segura de acordos,
                  garantindo que todas as cláusulas estejam em conformidade com
                  a legislação vigente e protegendo os direitos de ambas as
                  partes.
                </p>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Nossos Serviços
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Elaboração de Contratos
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Contratos de trabalho personalizados</li>
                      <li>• Contratos de prestação de serviços</li>
                      <li>• Acordos coletivos</li>
                      <li>• Termos de confidencialidade</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Rescisão Contratual
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Rescisão por justa causa</li>
                      <li>• Rescisão indireta</li>
                      <li>• Acordos de rescisão</li>
                      <li>• Cálculo de verbas rescisórias</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Benefícios da Assessoria Jurídica
                </h3>
                <ul className="space-y-3 text-gray-700 mb-8">
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Prevenção de conflitos:</strong> Contratos bem
                      elaborados evitam disputas futuras
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Conformidade legal:</strong> Todas as cláusulas em
                      conformidade com a CLT
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Proteção de direitos:</strong> Garantia dos
                      direitos de empregadores e empregados
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Economia:</strong> Evita custos com processos
                      judiciais
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Processo de Trabalho
                </h3>
                <div className="space-y-4">
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      1
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Análise da Situação
                      </h4>
                      <p className="text-gray-700">
                        Avaliamos as necessidades específicas do cliente e o
                        contexto da relação trabalhista
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Elaboração ou Revisão
                      </h4>
                      <p className="text-gray-700">
                        Criamos contratos personalizados ou revisamos documentos
                        existentes
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Orientação Jurídica
                      </h4>
                      <p className="text-gray-700">
                        Fornecemos orientação sobre direitos, deveres e
                        implicações legais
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
                  Precisa de Assessoria Contratual?
                </h3>
                <p className="text-gray-700 mb-6">
                  Entre em contato para uma consulta personalizada sobre seus
                  contratos trabalhistas.
                </p>
                <div className="space-y-4">
                  <AgendarConsultaButton variant="primary" size="md" />
                </div>
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <div className="flex items-center text-sm text-gray-600">
                    <Clock className="mr-2" />
                    <span>Retorno em horário comercial</span>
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
            Proteja Seus Direitos Contratuais
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            Não deixe problemas contratuais se tornarem grandes disputas. Tenha
            assessoria jurídica ao seu lado.
          </p>
          <AgendarConsultaButton variant="secondary" />
        </div>
      </section>
    </div>
  );
}
