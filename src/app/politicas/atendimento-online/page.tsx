import type { Metadata } from "next";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina(
  "/politicas/atendimento-online",
  {
    title: "Política de Atendimento Online - Dra. Karine Paulino",
    description:
      "Política de atendimento online da Dra. Karine Paulino - Advogada atuante em Direito do Trabalho, Família e Criminal.",
  },
);

export default function OnlineServicePolicy() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">
          Política de Atendimento Online
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-gray-600 mb-6">
            Esta política estabelece as diretrizes para o atendimento online
            prestado pela Dra. Karine Paulino através de nosso site e
            plataformas digitais.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Modalidades de Atendimento
          </h2>
          <p className="text-gray-600 mb-6">
            Oferecemos atendimento online através de:
          </p>
          <ul className="list-disc pl-6 text-gray-600 mb-6">
            <li>Consultas por videoconferência</li>
            <li>Atendimento via WhatsApp</li>
            <li>Orientações por email</li>
            <li>Análise de documentos online</li>
          </ul>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Horários de Atendimento
          </h2>
          <p className="text-gray-600 mb-6">
            Nosso atendimento online está disponível de segunda a quinta-feira,
            das 9h às 18h, e na sexta-feira, das 9h às 17h (horário de
            Brasília).
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">Agendamento</h2>
          <p className="text-gray-600 mb-6">
            As consultas online devem ser agendadas previamente através de
            nossos canais de contato. O agendamento está sujeito à
            disponibilidade de horários.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Confidencialidade
          </h2>
          <p className="text-gray-600 mb-6">
            Mantemos o mesmo padrão de confidencialidade e sigilo profissional
            em todos os atendimentos online, utilizando plataformas seguras e
            criptografadas.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">Limitações</h2>
          <p className="text-gray-600 mb-6">
            O atendimento online é adequado para consultas e orientações gerais.
            Casos complexos podem exigir atendimento presencial para melhor
            análise.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">Contato</h2>
          <p className="text-gray-600 mb-6">
            Para agendar seu atendimento online, entre em contato conosco
            através do email: advkarinecorreia@gmail.com ou WhatsApp: (54)
            99214-3922
          </p>
        </div>
      </div>
    </div>
  );
}
