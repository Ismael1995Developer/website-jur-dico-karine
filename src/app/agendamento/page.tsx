import { Metadata } from "next";
import AgendamentoComponent from "./AgendamentoComponent";

export const metadata: Metadata = {
  title: "Agendamento de Consulta - Dra. Karine Paulino",
  description:
    "Agende sua consulta jurídica. Escolha o advogado e área de atuação que melhor se adequa ao seu caso.",
  keywords: [
    "agendamento consulta",
    "consulta jurídica",
    "advogado online",
    "agendar advogado",
    "consulta jurídica online",
    "caxias do sul",
  ],
  authors: [{ name: "Dra. Karine Paulino" }],
  creator: "Dra. Karine Paulino",
  publisher: "Dra. Karine Paulino - Advogada",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/agendamento",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "https://karinepaulinoadvocacia.com.br/agendamento",
    siteName: "Dra. Karine Paulino - Advogada",
    title: "Agendamento de Consulta - Dra. Karine Paulino",
    description:
      "Agende sua consulta jurídica. Escolha o advogado e área de atuação que melhor se adequa ao seu caso.",
    images: [
      {
        url: "https://karinepaulinoadvocacia.com.br/images/social-share-1200x630.webp",
        width: 1200,
        height: 630,
        alt: "Agendamento de Consulta - Dra. Karine Paulino",
        type: "image/webp",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@karinepaulino",
    creator: "@karinepaulino",
    title: "Agendamento de Consulta - Dra. Karine Paulino",
    description: "Agende sua consulta jurídica.",
    images: [
      "https://karinepaulinoadvocacia.com.br/images/social-share-1200x630.webp",
    ],
  },
};

export default function AgendamentoPage() {
  return (
    <div className="min-h-screen bg-gray-50 pt-16 sm:pt-20">
      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {/* Header da página */}
        <div className="text-center mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-3 sm:mb-4">
            Agendamento de Consulta
          </h1>
          <p className="text-sm sm:text-base md:text-lg text-gray-600 max-w-2xl mx-auto px-2">
            Escolha o advogado e área de atuação que melhor se adequa ao seu
            caso. Nossa equipe está pronta para atendê-lo com excelência.
          </p>
        </div>

        {/* Processo de Agendamento */}
        <div className="max-w-4xl mx-auto">
          <AgendamentoComponent />
        </div>

        {/* Informações Adicionais */}
        <div className="max-w-4xl mx-auto mt-8 sm:mt-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white p-4 sm:p-6 rounded-lg shadow-md">
              <div className="text-blue-600 text-2xl sm:text-3xl mb-2 sm:mb-3">
                📞
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2">
                Atendimento Personalizado
              </h3>
              <p className="text-sm sm:text-base text-gray-600">
                Cada consulta é adaptada às suas necessidades específicas, com
                atendimento dedicado.
              </p>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-lg shadow-md">
              <div className="text-blue-600 text-2xl sm:text-3xl mb-2 sm:mb-3">
                ⚖️
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2">
                Atuação por Área
              </h3>
              <p className="text-sm sm:text-base text-gray-600">
                Nossos advogados são atuantes em suas respectivas áreas de
                atuação.
              </p>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-lg shadow-md sm:col-span-2 lg:col-span-1">
              <div className="text-blue-600 text-2xl sm:text-3xl mb-2 sm:mb-3">
                🕒
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2">
                Horários Flexíveis
              </h3>
              <p className="text-sm sm:text-base text-gray-600">
                Oferecemos horários que se adequam à sua rotina, incluindo
                finais de semana.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
