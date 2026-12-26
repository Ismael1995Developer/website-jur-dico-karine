import { Metadata } from "next";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina(
  "/politicas/atendimento-virtual",
  {
    title: "Política de Atendimento Virtual - Dra. Karine Paulino",
    description:
      "Conheça nossa política de atendimento virtual, diretrizes de uso e boas práticas para consultas online seguras e eficazes.",
    keywords: [
      "atendimento virtual",
      "consulta online",
      "advocacia digital",
      "política atendimento",
      "diretrizes virtuais",
      "Dra. Karine Paulino",
    ],
    openGraph: {
      title: "Política de Atendimento Virtual - Dra. Karine Paulino",
      description:
        "Conheça nossa política de atendimento virtual, diretrizes de uso e boas práticas para consultas online seguras e eficazes.",
      type: "website",
      locale: "pt_BR",
    },
  },
);

export default function AtendimentoVirtualPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-lg shadow-lg p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-primary-dark mb-4">
              Política de Atendimento Virtual
            </h1>
            <p className="text-lg text-gray-600">
              Diretrizes e boas práticas para consultas jurídicas online
            </p>
            <div className="mt-4 p-3 bg-blue-50 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>Última atualização:</strong> 06/10/2025
              </p>
            </div>
          </div>

          {/* Conteúdo Principal */}
          <div className="prose prose-lg max-w-none">
            {/* Introdução */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Introdução
              </h2>
              <p className="text-gray-700 mb-4 leading-relaxed">
                A Dra. Karine Paulino oferece atendimento virtual como uma
                alternativa moderna e segura para consultas jurídicas. Esta
                política estabelece as diretrizes, responsabilidades e boas
                práticas para garantir um atendimento eficaz e protegido para
                ambas as partes.
              </p>
              <p className="text-gray-700 leading-relaxed">
                O atendimento virtual é realizado através de plataformas seguras
                e criptografadas, mantendo o mesmo padrão de qualidade e sigilo
                profissional das consultas presenciais.
              </p>
            </section>

            {/* Passo a Passo do Atendimento */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-6">
                Passo a Passo do Atendimento Virtual
              </h2>

              <div className="space-y-6">
                {/* Passo 1 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <div className="flex items-start space-x-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center font-bold text-sm">
                      1
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        Agendamento da Consulta
                      </h3>
                      <ul className="text-gray-700 space-y-1">
                        <li>
                          • Entre em contato através do formulário do site,
                          WhatsApp ou telefone
                        </li>
                        <li>• Informe preferência por atendimento virtual</li>
                        <li>
                          • Forneça dados básicos e descrição resumida do caso
                        </li>
                        <li>
                          • Receberá confirmação com data, horário e link da
                          reunião
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Passo 2 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <div className="flex items-start space-x-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center font-bold text-sm">
                      2
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        Preparação para a Consulta
                      </h3>
                      <ul className="text-gray-700 space-y-1">
                        <li>• Teste sua conexão com internet e equipamentos</li>
                        <li>• Escolha um ambiente silencioso e privado</li>
                        <li>• Prepare documentos relevantes ao caso</li>
                        <li>
                          • Tenha em mãos dados pessoais e do processo (se
                          houver)
                        </li>
                        <li>• Acesse o link da reunião 5 minutos antes</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Passo 3 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <div className="flex items-start space-x-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center font-bold text-sm">
                      3
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        Durante a Consulta
                      </h3>
                      <ul className="text-gray-700 space-y-1">
                        <li>• Mantenha a câmera ligada para identificação</li>
                        <li>
                          • Descreva sua situação de forma clara e detalhada
                        </li>
                        <li>• Faça perguntas sobre seus direitos e opções</li>
                        <li>• Anote orientações e próximos passos</li>
                        <li>
                          • Solicite esclarecimentos sempre que necessário
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Passo 4 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <div className="flex items-start space-x-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-primary text-white rounded-full flex items-center justify-center font-bold text-sm">
                      4
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        Após a Consulta
                      </h3>
                      <ul className="text-gray-700 space-y-1">
                        <li>• Receberá um resumo das orientações por e-mail</li>
                        <li>
                          • Documentos necessários serão solicitados se
                          aplicável
                        </li>
                        <li>
                          • Próximos passos serão definidos conforme o caso
                        </li>
                        <li>• Poderá agendar retornos conforme necessário</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Diretrizes de Segurança */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Diretrizes de Segurança e Privacidade
              </h2>

              <div className="bg-yellow-50 border-l-4 border-yellow-400 p-6 mb-6">
                <h3 className="text-lg font-semibold text-yellow-800 mb-2">
                  ⚠️ Regras Importantes
                </h3>
                <ul className="text-yellow-700 space-y-2">
                  <li>
                    • <strong>É PROIBIDO gravar</strong> a consulta virtual
                  </li>
                  <li>
                    • <strong>É PROIBIDO tirar fotos</strong> ou capturas de
                    tela
                  </li>
                  <li>
                    • <strong>É PROIBIDO compartilhar</strong> o link da reunião
                  </li>
                  <li>
                    • <strong>É PROIBIDO permitir</strong> a presença de
                    terceiros não autorizados
                  </li>
                  <li>
                    • <strong>É PROIBIDO usar</strong> as informações para
                    outros fins que não sejam jurídicos
                  </li>
                </ul>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-green-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-green-800 mb-3">
                    ✅ O que é PERMITIDO:
                  </h3>
                  <ul className="text-green-700 space-y-2">
                    <li>• Fazer anotações pessoais durante a consulta</li>
                    <li>• Solicitar esclarecimentos sobre orientações</li>
                    <li>• Agendar retornos para acompanhamento</li>
                    <li>• Encaminhar documentos por e-mail seguro</li>
                    <li>
                      • Comunicar-se via WhatsApp ou telefone após a consulta
                    </li>
                  </ul>
                </div>

                <div className="bg-red-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-red-800 mb-3">
                    ❌ O que é PROIBIDO:
                  </h3>
                  <ul className="text-red-700 space-y-2">
                    <li>• Gravar áudio ou vídeo da consulta</li>
                    <li>• Tirar fotos ou screenshots</li>
                    <li>• Compartilhar informações com terceiros</li>
                    <li>• Usar as informações para fins não jurídicos</li>
                    <li>• Permitir acesso não autorizado à consulta</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Responsabilidades */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Responsabilidades das Partes
              </h2>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-blue-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-blue-800 mb-3">
                    Responsabilidades do Cliente:
                  </h3>
                  <ul className="text-blue-700 space-y-2">
                    <li>• Manter ambiente privado e silencioso</li>
                    <li>• Ter conexão estável com a internet</li>
                    <li>• Respeitar horário agendado</li>
                    <li>• Fornecer informações verdadeiras e completas</li>
                    <li>• Não gravar ou fotografar a consulta</li>
                    <li>• Manter sigilo sobre orientações recebidas</li>
                  </ul>
                </div>

                <div className="bg-purple-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-purple-800 mb-3">
                    Responsabilidades do Escritório:
                  </h3>
                  <ul className="text-purple-700 space-y-2">
                    <li>• Manter sigilo profissional absoluto</li>
                    <li>• Não gravar ou armazenar imagens das consultas</li>
                    <li>• Usar plataformas seguras e criptografadas</li>
                    <li>• Fornecer orientações jurídicas precisas</li>
                    <li>• Respeitar horário agendado</li>
                    <li>• Manter confidencialidade total do caso</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Tecnologia e Segurança */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Tecnologia e Segurança
              </h2>
              <div className="bg-gray-50 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  Plataformas Utilizadas:
                </h3>
                <ul className="text-gray-700 space-y-2">
                  <li>
                    • <strong>Google Meet:</strong> Plataforma segura e
                    criptografada
                  </li>
                  <li>
                    • <strong>Zoom:</strong> Reuniões protegidas por senha
                  </li>
                  <li>
                    • <strong>Microsoft Teams:</strong> Ambiente corporativo
                    seguro
                  </li>
                  <li>
                    • <strong>WhatsApp Video:</strong> Para consultas rápidas
                  </li>
                </ul>

                <h3 className="text-lg font-semibold text-gray-900 mb-3 mt-6">
                  Medidas de Segurança:
                </h3>
                <ul className="text-gray-700 space-y-2">
                  <li>• Todas as reuniões são protegidas por senha</li>
                  <li>• Criptografia de ponta a ponta</li>
                  <li>• Não há gravação automática das sessões</li>
                  <li>• Links únicos para cada consulta</li>
                  <li>• Ambiente controlado pelo escritório</li>
                </ul>
              </div>
            </section>

            {/* Limitações */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Limitações do Atendimento Virtual
              </h2>
              <div className="bg-orange-50 border-l-4 border-orange-400 p-6">
                <p className="text-orange-800 mb-3">
                  <strong>Importante:</strong> O atendimento virtual é adequado
                  para:
                </p>
                <ul className="text-orange-700 space-y-2">
                  <li>• Consultas e orientações jurídicas</li>
                  <li>• Análise preliminar de casos</li>
                  <li>• Esclarecimentos sobre procedimentos</li>
                  <li>• Acompanhamento de processos</li>
                </ul>
                <p className="text-orange-800 mt-4">
                  <strong>Não substitui:</strong> Consultas presenciais quando
                  necessárias para assinatura de documentos, audiências ou
                  procedimentos que exijam presença física.
                </p>
              </div>
            </section>

            {/* Contato */}
            <section className="mb-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Dúvidas e Contato
              </h2>
              <div className="bg-gray-50 rounded-lg p-6">
                <p className="text-gray-700 mb-4">
                  Para esclarecimentos sobre esta política ou agendamento de
                  consultas virtuais:
                </p>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="font-semibold text-gray-900">WhatsApp:</p>
                    <p className="text-gray-700">(54) 99214-3922</p>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">E-mail:</p>
                    <p className="text-gray-700">advkarinecorreia@gmail.com</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Footer da Política */}
            <div className="border-t border-gray-200 pt-6 mt-8">
              <p className="text-sm text-gray-500 text-center">
                Esta política pode ser atualizada periodicamente. Recomendamos
                revisar regularmente para estar ciente de eventuais mudanças.
              </p>
              <p className="text-sm text-gray-500 text-center mt-2">
                Dra. Karine Paulino - OAB/RS 137.760
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
