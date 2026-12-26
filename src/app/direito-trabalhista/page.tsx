import { generatePageMetadata } from "@/components/PageMeta";
import { Metadata } from "next";

export const metadata: Metadata = generatePageMetadata({
  title: "Direito Trabalhista - Dra. Karine Paulino",
  description:
    "Advogada atuante em Direito Trabalhista em Caxias do Sul. Consultoria trabalhista, rescisões, direitos trabalhistas e defesa dos trabalhadores.",
  url: "/direito-trabalhista",
  specialization: "trabalhista",
  keywords: [
    "advogada trabalhista",
    "direito trabalhista",
    "rescisão trabalhista",
    "consulta trabalhista",
    "caxias do sul",
    "verbas trabalhistas",
    "acordo trabalhista",
    "defesa trabalhista",
  ],
});

export default function DireitoTrabalhistaPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-6">
          Direito Trabalhista
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-xl text-gray-700 mb-8">
            atuante em Direito Trabalhista com ampla experiência em defesa dos
            direitos dos trabalhadores.
          </p>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-white p-6 rounded-lg shadow-md">
              <h2 className="text-2xl font-semibold text-gray-900 mb-4">
                Áreas de Atuação
              </h2>
              <ul className="space-y-2 text-gray-700">
                <li>• Rescisões Trabalhistas</li>
                <li>• Verbas Rescisórias</li>
                <li>• Horas Extras</li>
                <li>• Adicional Noturno</li>
                <li>• Férias e 13º Salário</li>
                <li>• FGTS</li>
              </ul>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-md">
              <h2 className="text-2xl font-semibold text-gray-900 mb-4">
                Como Podemos Ajudar
              </h2>
              <ul className="space-y-2 text-gray-700">
                <li>• Consultoria Trabalhista</li>
                <li>• Negociação de Acordos</li>
                <li>• Ações Trabalhistas</li>
                <li>• Defesa em Audiências</li>
                <li>• Cálculo de Verbas</li>
                <li>• Orientação Jurídica</li>
              </ul>
            </div>
          </div>

          <div className="mt-12 bg-blue-50 p-8 rounded-lg">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Entre em Contato
            </h2>
            <p className="text-lg text-gray-700 mb-6">
              Precisa de orientação trabalhista? Entre em contato para uma
              consulta personalizada.
            </p>
            <a
              href="https://wa.me/5554992143922"
              className="inline-flex items-center px-6 py-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors"
            >
              Falar pelo WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
