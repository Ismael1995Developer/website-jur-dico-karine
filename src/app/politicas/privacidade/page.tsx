import { Metadata } from "next";
import { formatInstantDateBR } from "@/lib/datas";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina("/politicas/privacidade", {
  title: "Política de Privacidade - Dra. Karine Paulino",
  description:
    "Política de privacidade e proteção de dados pessoais conforme a LGPD.",
});

export default function PrivacidadePage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <h1 className="text-4xl font-bold text-gray-900 mb-8">
          Política de Privacidade
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-gray-600 mb-6">
            <strong>Última atualização:</strong>{" "}
            {formatInstantDateBR(new Date())}
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            1. Informações Gerais
          </h2>
          <p className="text-gray-600 mb-4">
            A Dra. Karine Paulino, inscrita na OAB/RS sob o número 137.760, com
            sede em Caxias do Sul - RS, é responsável pelo tratamento dos dados
            pessoais coletados através deste site, em conformidade com a Lei
            Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018).
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            2. Dados Coletados
          </h2>
          <p className="text-gray-600 mb-4">
            Coletamos os seguintes tipos de dados pessoais:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Nome completo</li>
            <li>Endereço de e-mail</li>
            <li>Número de telefone</li>
            <li>Informações sobre sua questão jurídica</li>
            <li>Dados de navegação no site (cookies)</li>
            <li>
              Dados de comportamento e qualificação: páginas visitadas, tempo de
              permanência, interações (calculadora, assistente virtual, cliques
              em WhatsApp/agendamento) e a classificação automática resultante
              (lead frio, morno ou quente)
            </li>
          </ul>
          <p className="text-gray-600 mb-4">
            Os dados de comportamento são associados a um identificador
            pseudônimo gerado no seu navegador e tratados com base no{" "}
            <strong>interesse legítimo</strong> de compreender a demanda e
            aprimorar o atendimento. Essa coleta depende do seu consentimento de
            cookies de análise e pode ser interrompida a qualquer momento ao
            recusá-los.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            3. Finalidade do Tratamento
          </h2>
          <p className="text-gray-600 mb-4">
            Utilizamos seus dados pessoais para:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Responder às suas consultas e solicitações</li>
            <li>Agendar consultas e reuniões</li>
            <li>Prestar serviços jurídicos</li>
            <li>
              Enviar comunicações sobre nossos serviços (com seu consentimento)
            </li>
            <li>Melhorar a experiência do usuário em nosso site</li>
            <li>Cumprir obrigações legais</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            4. Base Legal
          </h2>
          <p className="text-gray-600 mb-4">
            O tratamento dos seus dados pessoais é baseado em:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>
              <strong>Consentimento:</strong> Para comunicações promocionais
            </li>
            <li>
              <strong>Execução de contrato:</strong> Para prestação de serviços
              jurídicos
            </li>
            <li>
              <strong>Interesse legítimo:</strong> Para melhorar nossos serviços
            </li>
            <li>
              <strong>Obrigação legal:</strong> Para cumprimento de normas
              aplicáveis
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            5. Compartilhamento de Dados
          </h2>
          <p className="text-gray-600 mb-4">
            Seus dados pessoais não serão compartilhados com terceiros, exceto:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Quando necessário para a prestação dos serviços jurídicos</li>
            <li>Para cumprimento de obrigação legal</li>
            <li>Com seu consentimento expresso</li>
            <li>Para proteção de direitos em processos judiciais</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            6. Seus Direitos
          </h2>
          <p className="text-gray-600 mb-4">
            Você tem os seguintes direitos em relação aos seus dados pessoais:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Confirmar a existência de tratamento</li>
            <li>Acessar seus dados</li>
            <li>Corrigir dados incompletos ou inexatos</li>
            <li>Solicitar a anonimização ou eliminação</li>
            <li>Solicitar a portabilidade</li>
            <li>Revogar o consentimento</li>
            <li>Obter informações sobre o compartilhamento</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            7. Segurança dos Dados
          </h2>
          <p className="text-gray-600 mb-4">
            Adotamos medidas técnicas e organizacionais adequadas para proteger
            seus dados pessoais contra acesso não autorizado, alteração,
            divulgação ou destruição, incluindo:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Criptografia de dados sensíveis</li>
            <li>Controle de acesso restrito</li>
            <li>Monitoramento de segurança</li>
            <li>Treinamento da equipe</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            8. Retenção de Dados
          </h2>
          <p className="text-gray-600 mb-4">
            Mantemos seus dados pessoais pelo tempo necessário para cumprir as
            finalidades descritas nesta política, observando os prazos legais
            aplicáveis, especialmente:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-4">
            <li>Dados de clientes: 5 anos após o término do contrato</li>
            <li>Dados de navegação: 12 meses</li>
            <li>
              Leads de captação não convertidos: até 180 dias após o último
              acesso, quando são automaticamente eliminados
            </li>
            <li>Dados para cumprimento legal: conforme legislação aplicável</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            9. Cookies
          </h2>
          <p className="text-gray-600 mb-4">
            Utilizamos cookies para melhorar sua experiência em nosso site. Você
            pode configurar seu navegador para recusar cookies, mas isso pode
            afetar o funcionamento do site.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            10. Alterações na Política
          </h2>
          <p className="text-gray-600 mb-4">
            Esta política pode ser atualizada periodicamente. As alterações
            serão comunicadas através do site e, quando aplicável, por e-mail.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            11. Contato
          </h2>
          <p className="text-gray-600 mb-4">
            Para exercer seus direitos ou esclarecer dúvidas sobre esta
            política, entre em contato conosco:
          </p>
          <ul className="list-none text-gray-600 mb-4">
            <li>
              <strong>E-mail:</strong> advkarinecorreia@gmail.com
            </li>
            <li>
              <strong>Telefone:</strong> (54) 99214-3922
            </li>
            <li>
              <strong>Endereço:</strong> Rua Marquês do Herval, 1439 - Sala 303
              - Centro Caxias do Sul - RS 95020-261 Brasil
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4">
            12. Autoridade Nacional de Proteção de Dados (ANPD)
          </h2>
          <p className="text-gray-600 mb-4">
            Você pode apresentar reclamações à ANPD sobre o tratamento de seus
            dados pessoais através do site:{" "}
            <a
              href="https://www.gov.br/anpd"
              className="text-blue-600 hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              www.gov.br/anpd
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
