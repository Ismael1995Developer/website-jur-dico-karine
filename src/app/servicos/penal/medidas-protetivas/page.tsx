import { Metadata } from "next";
import Link from "next/link";
import { generateSEOMetadata } from "@/components/SEO";
import { CheckCircle, Clock, AlertTriangle, Heart } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title:
    "Medidas Protetivas - Lei Maria da Penha | Dra. Karine Paulino | Caxias do Sul",
  description:
    "Solicitação e acompanhamento de medidas protetivas para vítimas de violência doméstica e familiar. Orientação jurídica em Caxias do Sul.",
  keywords: [
    "medidas protetivas",
    "lei maria da penha",
    "violência doméstica",
    "advogado penal Caxias do Sul",
    "proteção vítima",
  ],
  canonical: "/servicos/penal/medidas-protetivas",
});

export default function MedidasProtetivasPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Penal", url: "/servicos/penal" },
    { name: "Medidas Protetivas", url: "/servicos/penal/medidas-protetivas" },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Medidas Protetivas
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Solicitação e acompanhamento de medidas protetivas para vítimas de
              violência doméstica e familiar. Orientação jurídica baseada na Lei
              Maria da Penha.
            </p>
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
                  Proteção Imediata para Vítimas de Violência
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  As medidas protetivas são instrumentos jurídicos essenciais
                  para proteger vítimas de violência doméstica e familiar.
                  Oferecemos assessoria completa na solicitação e acompanhamento
                  dessas medidas, garantindo a segurança e os direitos da
                  vítima.
                </p>

                <div className="bg-blue-50 border-l-4 border-blue-400 p-6 mb-8">
                  <div className="flex">
                    <AlertTriangle className="text-blue-400 mr-3 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-blue-800 mb-2">
                        Emergência - Ligue 180
                      </h4>
                      <p className="text-blue-700">
                        Em caso de violência imediata, ligue para a Central de
                        Atendimento à Mulher (180) ou para a Polícia Militar
                        (190). Depois procure assistência jurídica adequada.
                      </p>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Tipos de Medidas Protetivas
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Medidas de Proteção à Vítima
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Afastamento do agressor</li>
                      <li>• Proibição de contato</li>
                      <li>• Restrição de aproximação</li>
                      <li>• Proteção do domicílio</li>
                      <li>• Proteção dos filhos</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Medidas de Proteção Patrimonial
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Restituição de bens</li>
                      <li>• Proibição de alienação</li>
                      <li>• Suspensão de procuração</li>
                      <li>• Prestação de alimentos</li>
                      <li>• Separação de corpos</li>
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
                      <strong>Solicitação de medidas protetivas:</strong> Ação
                      imediata para proteção da vítima
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Acompanhamento processual:</strong> Monitoramento
                      do cumprimento das medidas
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Renovação de medidas:</strong> Manutenção da
                      proteção quando necessário
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Orientação completa:</strong> Direitos da vítima e
                      procedimentos legais
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Defesa em processo criminal:</strong>{" "}
                      Representação na ação penal contra o agressor
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Quem Pode Solicitar Medidas Protetivas?
                </h3>
                <div className="bg-blue-50 border-l-4 border-blue-400 p-6 mb-8">
                  <div className="flex">
                    <Heart className="text-blue-400 mr-3 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-blue-800 mb-2">
                        Vítimas de Violência Doméstica
                      </h4>
                      <ul className="text-blue-700 space-y-1">
                        <li>• Mulheres vítimas de violência</li>
                        <li>• Homens vítimas de violência</li>
                        <li>• Crianças e adolescentes</li>
                        <li>• Idosos vítimas de violência</li>
                        <li>• Pessoas com deficiência</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Como Solicitar as Medidas
                </h3>
                <div className="space-y-4">
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      1
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Registro da Ocorrência
                      </h4>
                      <p className="text-gray-700">
                        Registro na Delegacia da Mulher ou Delegacia Civil
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Solicitação das Medidas
                      </h4>
                      <p className="text-gray-700">
                        Pedido ao Juizado de Violência Doméstica
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Audiência de Conciliação
                      </h4>
                      <p className="text-gray-700">
                        Audiência para estabelecimento das medidas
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
                        Monitoramento do cumprimento das medidas
                      </p>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Documentação Necessária
                </h3>
                <div className="bg-gray-100 p-6 rounded-lg mb-8">
                  <ul className="space-y-2 text-gray-700">
                    <li>• Boletim de ocorrência</li>
                    <li>• Documentos pessoais</li>
                    <li>• Comprovante de residência</li>
                    <li>• Testemunhas (se houver)</li>
                    <li>• Fotos de lesões (se houver)</li>
                    <li>• Mensagens ameaçadoras</li>
                    <li>• Outras provas da violência</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
                <h3 className="text-xl font-bold text-primary-dark mb-4">
                  Sofrendo Violência Doméstica?
                </h3>
                <p className="text-gray-700 mb-6">
                  Você não está sozinha! Busque orientação jurídica para
                  proteção imediata.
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
                <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                  <p className="text-sm text-blue-700 font-medium">
                    <strong>Emergência:</strong> Ligue 180 ou 190
                  </p>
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
            Quebre o Ciclo da Violência
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            Você tem direito à proteção. Não sofra calada. Busque orientação
            jurídica sobre as medidas cabíveis para a sua segurança e a de sua
            família.
          </p>
        </div>
      </section>
    </div>
  );
}
