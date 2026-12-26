import { Metadata } from "next";
import { formatInstantDateBR } from "@/lib/datas";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina("/politicas/cookie", {
  title: "Política de Cookies - Dra. Karine Paulino",
  description:
    "Entenda como utilizamos cookies em nosso site e como gerenciar suas preferências de privacidade.",
  keywords: [
    "política de cookies",
    "privacidade",
    "LGPD",
    "cookies",
    "proteção de dados",
    "Dra. Karine Paulino",
  ],
  openGraph: {
    title: "Política de Cookies - Dra. Karine Paulino",
    description:
      "Entenda como utilizamos cookies em nosso site e como gerenciar suas preferências de privacidade.",
    type: "website",
  },
});

export default function CookiePolicyPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-r from-primary-dark via-primary to-primary-light text-white py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-6">
              Política de Cookies
            </h1>
            <p className="text-xl text-neutral-light max-w-3xl mx-auto">
              Entenda como utilizamos cookies e tecnologias similares em nosso
              site
            </p>
          </div>
        </div>
      </section>

      {/* Content */}
      <section className="py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-xl shadow-lg p-8 md:p-12">
            <div className="prose prose-lg max-w-none">
              <p className="text-gray-600 mb-6">
                <strong>Última atualização:</strong>{" "}
                {formatInstantDateBR(new Date())}
              </p>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                O que são Cookies?
              </h2>
              <p className="text-gray-700 mb-6">
                Cookies são pequenos arquivos de texto armazenados no seu
                dispositivo quando você visita um site. Eles são amplamente
                utilizados para fazer os sites funcionarem de forma mais
                eficiente, bem como para fornecer informações aos proprietários
                do site.
              </p>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Como Utilizamos Cookies
              </h2>
              <p className="text-gray-700 mb-6">
                Utilizamos cookies para melhorar sua experiência em nosso site,
                analisar o tráfego e personalizar conteúdo. Nossos cookies são
                categorizados da seguinte forma:
              </p>

              <div className="space-y-6 mb-8">
                <div className="border-l-4 border-primary pl-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    🍪 Cookies Necessários
                  </h3>
                  <p className="text-gray-700 mb-2">
                    Essenciais para o funcionamento básico do site. Estes
                    cookies não podem ser desabilitados.
                  </p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1">
                    <li>Manter sua sessão ativa</li>
                    <li>Lembrar suas preferências de cookies</li>
                    <li>Garantir a segurança do site</li>
                  </ul>
                </div>

                <div className="border-l-4 border-blue-500 pl-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    📊 Cookies de Analytics
                  </h3>
                  <p className="text-gray-700 mb-2">
                    Ajudam-nos a entender como os visitantes interagem com o
                    site, fornecendo informações sobre as páginas visitadas,
                    tempo de permanência e possíveis erros.
                  </p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1">
                    <li>Google Analytics (anônimo)</li>
                    <li>
                      Microsoft Clarity (mapa de calor e gravação anônima da
                      navegação, com campos de formulário mascarados)
                    </li>
                    <li>Métricas de performance</li>
                    <li>Análise de comportamento do usuário</li>
                  </ul>
                </div>

                <div className="border-l-4 border-green-500 pl-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    🎯 Cookies de Marketing
                  </h3>
                  <p className="text-gray-700 mb-2">
                    Usados para exibir anúncios relevantes e medir a eficácia de
                    campanhas publicitárias.
                  </p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1">
                    <li>Facebook Pixel</li>
                    <li>Google Ads</li>
                    <li>Remarketing</li>
                  </ul>
                </div>

                <div className="border-l-4 border-purple-500 pl-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    ⚙️ Cookies Funcionais
                  </h3>
                  <p className="text-gray-700 mb-2">
                    Permitem funcionalidades aprimoradas e personalização, como
                    lembrar suas preferências.
                  </p>
                  <ul className="list-disc list-inside text-gray-600 space-y-1">
                    <li>Preferências de idioma</li>
                    <li>Configurações de acessibilidade</li>
                    <li>Personalização de conteúdo</li>
                  </ul>
                </div>
              </div>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Gerenciando Seus Cookies
              </h2>
              <p className="text-gray-700 mb-4">
                Você pode controlar e/ou deletar cookies como desejar. Você pode
                deletar todos os cookies que já estão no seu computador e pode
                configurar a maioria dos navegadores para impedir que sejam
                colocados. Se você fizer isso, talvez precise ajustar
                manualmente algumas preferências toda vez que visitar um site.
              </p>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-semibold text-blue-900 mb-2">
                  Como Alterar Suas Preferências
                </h3>
                <ol className="list-decimal list-inside text-blue-800 space-y-2">
                  <li>
                    Clique no botão &quot;Personalizar&quot; no banner de
                    cookies
                  </li>
                  <li>
                    Ative ou desative as categorias de cookies conforme desejado
                  </li>
                  <li>
                    Clique em &quot;Salvar Preferências&quot; para aplicar as
                    mudanças
                  </li>
                  <li>
                    Você pode alterar suas preferências a qualquer momento
                  </li>
                </ol>
              </div>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Cookies de Terceiros
              </h2>
              <p className="text-gray-700 mb-4">
                Alguns cookies em nosso site são colocados por serviços de
                terceiros. Estes incluem:
              </p>
              <ul className="list-disc list-inside text-gray-700 space-y-2 mb-6">
                <li>
                  <strong>Google Analytics:</strong> Para análise de tráfego e
                  comportamento do usuário
                </li>
                <li>
                  <strong>Microsoft Clarity:</strong> Para mapa de calor de
                  cliques e análise anônima da navegação (só com o seu aceite de
                  cookies de analytics)
                </li>
                <li>
                  <strong>Google Maps:</strong> Para exibir mapas interativos
                </li>
                <li>
                  <strong>Redes Sociais:</strong> Para botões de
                  compartilhamento e integração
                </li>
              </ul>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Seus Direitos
              </h2>
              <p className="text-gray-700 mb-4">
                De acordo com a Lei Geral de Proteção de Dados (LGPD), você tem
                os seguintes direitos:
              </p>
              <ul className="list-disc list-inside text-gray-700 space-y-2 mb-6">
                <li>Confirmar a existência de tratamento de dados</li>
                <li>Acessar seus dados pessoais</li>
                <li>Corrigir dados incompletos, inexatos ou desatualizados</li>
                <li>
                  Solicitar a anonimização, bloqueio ou eliminação de dados
                </li>
                <li>Revogar o consentimento a qualquer momento</li>
              </ul>

              <h2 className="text-2xl font-bold text-primary-dark mb-4">
                Contato
              </h2>
              <p className="text-gray-700 mb-4">
                Se você tiver dúvidas sobre nossa política de cookies ou desejar
                exercer seus direitos, entre em contato conosco:
              </p>
              <div className="bg-gray-50 rounded-lg p-6">
                <p className="text-gray-700 mb-2">
                  <strong>Dra. Karine Paulino - Advogada</strong>
                </p>
                <p className="text-gray-700 mb-2">
                  <strong>E-mail:</strong> advkarinecorreia@gmail.com
                </p>
                <p className="text-gray-700 mb-2">
                  <strong>Telefone:</strong> (54) 99214-3922
                </p>
                <p className="text-gray-700">
                  <strong>OAB/RS:</strong> 137.760
                </p>
              </div>

              <div className="mt-8 p-6 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p className="text-yellow-800 text-sm">
                  <strong>Importante:</strong> Esta política de cookies pode ser
                  atualizada periodicamente. Recomendamos que você revise esta
                  página regularmente para se manter informado sobre como
                  utilizamos cookies.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
