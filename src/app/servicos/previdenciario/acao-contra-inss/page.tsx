import { Metadata } from "next";
import Link from "next/link";
import { generateSEOMetadata } from "@/components/SEO";
import { CheckCircle, Clock, Shield } from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = generateSEOMetadata({
  title: "Ação Judicial Contra o INSS - Dra. Karine Paulino | Caxias do Sul",
  description:
    "Atuação em processos judiciais contra o INSS para garantir direitos previdenciários negados ou em atraso. Advogado atuante em Caxias do Sul.",
  keywords: [
    "ação contra INSS",
    "processo INSS",
    "direitos previdenciários",
    "advogado previdenciário Caxias do Sul",
    "benefícios negados INSS",
  ],
  canonical: "/servicos/previdenciario/acao-contra-inss",
});

export default function AcaoContraInssPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Previdenciário", url: "/servicos/previdenciario" },
    {
      name: "Ação Contra o INSS",
      url: "/servicos/previdenciario/acao-contra-inss",
    },
  ];
  return (
    <div className="min-h-screen bg-gray-50">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Ação Judicial Contra o INSS
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Atuação em processos judiciais contra o INSS para garantir
              direitos previdenciários negados ou em atraso. Defesa completa dos
              seus direitos previdenciários.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/agendamento"
                className="bg-white text-primary px-8 py-4 rounded-lg font-bold hover:bg-neutral-light transition-all duration-200 text-center"
              >
                Agendar atendimento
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
                  Quando Processar o INSS?
                </h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  Processos judiciais contra o INSS são necessários quando o
                  órgão nega indevidamente benefícios, demora na análise de
                  pedidos ou não reconhece direitos previdenciários legítimos.
                  Oferecemos representação completa em todas as fases do
                  processo.
                </p>

                <div className="bg-primary border-l-4 border-primary-dark p-6 mb-8">
                  <div className="flex">
                    <Shield className="text-white mr-3 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-white mb-2">
                        Situações Comuns
                      </h4>
                      <ul className="text-white space-y-1">
                        <li>• Benefício negado indevidamente</li>
                        <li>• Demora excessiva na análise</li>
                        <li>• Valores incorretos pagos</li>
                        <li>• Cancelamento injustificado</li>
                        <li>• Revisão de benefício negada</li>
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
                      Ação de Conhecimento
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Aposentadoria negada</li>
                      <li>• Auxílio-doença negado</li>
                      <li>• BPC/LOAS negado</li>
                      <li>• Salário-maternidade</li>
                      <li>• Pensão por morte</li>
                    </ul>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow-md">
                    <h4 className="text-xl font-bold text-primary-dark mb-3">
                      Ação de Execução
                    </h4>
                    <ul className="space-y-2 text-gray-700">
                      <li>• Cobrança de atrasados</li>
                      <li>• Correção de valores</li>
                      <li>• Cumprimento de sentença</li>
                      <li>• Multa por atraso</li>
                      <li>• Honorários advocatícios</li>
                    </ul>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Vantagens do Processo Judicial
                </h3>
                <ul className="space-y-3 text-gray-700 mb-8">
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Decisão mais rápida:</strong> Prazos judiciais são
                      mais rigorosos que administrativos
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Valores atualizados:</strong> Correção monetária e
                      juros desde a data do direito
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Multa por atraso:</strong> Penalidade de 1% ao mês
                      sobre o valor devido
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Honorários:</strong> Possibilidade de condenação
                      do INSS ao pagamento dos honorários
                    </span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="text-primary mt-1 mr-3 flex-shrink-0" />
                    <span>
                      <strong>Tutela de urgência:</strong> Possibilidade de
                      antecipação de benefício
                    </span>
                  </li>
                </ul>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Fases do Processo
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
                        Estudo detalhado da situação e documentação para
                        identificar os direitos violados
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      2
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Elaboração da Petição
                      </h4>
                      <p className="text-gray-700">
                        Redação da ação com fundamentos jurídicos e pedidos
                        específicos
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      3
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">
                        Acompanhamento Processual
                      </h4>
                      <p className="text-gray-700">
                        Monitoramento de prazos, defesas e eventuais perícias
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start">
                    <div className="bg-primary text-white rounded-full w-8 h-8 flex items-center justify-center font-bold mr-4 mt-1">
                      4
                    </div>
                    <div>
                      <h4 className="font-bold text-primary-dark">Execução</h4>
                      <p className="text-gray-700">
                        Cobrança dos valores devidos após sentença favorável
                      </p>
                    </div>
                  </div>
                </div>

                <h3 className="text-2xl font-bold text-primary-dark mb-4">
                  Documentação Necessária
                </h3>
                <div className="bg-gray-100 p-6 rounded-lg mb-8">
                  <ul className="space-y-2 text-gray-700">
                    <li>• Documentos pessoais (RG, CPF)</li>
                    <li>• Carteira de trabalho</li>
                    <li>• Comprovantes de contribuição</li>
                    <li>• Decisões do INSS</li>
                    <li>• Atestados médicos</li>
                    <li>• Comprovantes de renda</li>
                    <li>• Certidões de tempo de contribuição</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
                <h3 className="text-xl font-bold text-primary-dark mb-4">
                  Benefício Negado pelo INSS?
                </h3>
                <p className="text-gray-700 mb-6">
                  Não desista! Muitos benefícios negados são concedidos via
                  processo judicial.
                </p>
                <div className="space-y-4">
                  <Link
                    href="/agendamento"
                    className="block bg-primary text-white px-6 py-3 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
                  >
                    Agendar atendimento
                  </Link>
                  <Link
                    href="https://wa.me/5551999999999"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block bg-primary text-white px-6 py-3 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center"
                  >
                    Falar pelo WhatsApp
                  </Link>
                </div>
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <div className="flex items-center text-sm text-gray-600">
                    <Clock className="mr-2" />
                    <span>Análise do caso</span>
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
            Não Aceite a Negativa do INSS
          </h2>
          <p className="text-xl text-neutral-light mb-8 max-w-2xl mx-auto">
            Muitos benefícios negados administrativamente são concedidos via
            processo judicial. Busque seus direitos!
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
