import type { Metadata } from "next";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina(
  "/politicas/comunicacao-contato",
  {
    title: "Política de Comunicação e Contato - Dra. Karine Paulino",
    description:
      "Política de comunicação e contato da Dra. Karine Paulino - Advogada atuante em Direito do Trabalho, Família e Criminal.",
  },
);

export default function CommunicationContactPolicy() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">
          Política de Comunicação e Contato
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-gray-600 mb-6">
            Esta política estabelece as diretrizes para comunicação e contato
            entre a Dra. Karine Paulino e seus clientes, potenciais clientes e
            visitantes do site.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Canais de Comunicação
          </h2>
          <p className="text-gray-600 mb-6">
            Mantemos os seguintes canais de comunicação:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-6">
            <li>Email: advkarinecorreia@gmail.com</li>
            <li>WhatsApp: (54) 99214-3922</li>
            <li>Instagram: @karinepaulinoadvocacia</li>
            <li>LinkedIn: karinepaulinoadvocacia</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Tempo de Resposta
          </h2>
          <p className="text-gray-600 mb-6">
            Comprometemo-nos a responder todas as comunicações em até 24 horas
            úteis, de segunda a quinta-feira, das 9h às 18h, e na sexta-feira,
            das 9h às 17h.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Confidencialidade
          </h2>
          <p className="text-gray-600 mb-6">
            Todas as comunicações são tratadas com absoluto sigilo profissional,
            conforme estabelecido no Código de Ética da OAB.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Uso de Dados
          </h2>
          <p className="text-gray-600 mb-6">
            Os dados fornecidos através de nossos canais de comunicação são
            utilizados exclusivamente para prestação de serviços jurídicos e
            comunicação relacionada.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Marketing e Comunicações
          </h2>
          <p className="text-gray-600 mb-6">
            Enviamos comunicações promocionais apenas para clientes que
            autorizaram expressamente o recebimento de tais informações.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">Contato</h2>
          <p className="text-gray-600 mb-6">
            Para dúvidas sobre nossa política de comunicação, entre em contato
            conosco através do email: advkarinecorreia@gmail.com
          </p>
        </div>
      </div>
    </div>
  );
}
