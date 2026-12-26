import { Metadata } from "next";
import AgendamentoComponent from "./AgendamentoComponent";
import { BotaoWhatsApp } from "@/components/ui/BotoesContato";
import { HORARIO_TEXTO } from "@/config/horario";
import { OAB } from "@/data/escritorio";

export const metadata: Metadata = {
  title: "Agendar atendimento | Dra. Karine Paulino, advogada",
  description:
    "Agende um atendimento com a Dra. Karine Paulino: presencial em Caxias do Sul ou online para todo o RS. Escolha o dia e o horário; a confirmação é feita pelo WhatsApp.",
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
    title: "Agendar atendimento | Dra. Karine Paulino, advogada",
    description:
      "Agende um atendimento com a Dra. Karine Paulino: presencial em Caxias do Sul ou online para todo o RS. Escolha o dia e o horário; a confirmação é feita pelo WhatsApp.",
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
    title: "Agendar atendimento | Dra. Karine Paulino, advogada",
    description: "Agende sua consulta jurídica.",
    images: [
      "https://karinepaulinoadvocacia.com.br/images/social-share-1200x630.webp",
    ],
  },
};

export default function AgendamentoPage() {
  return (
    <div className="bg-gray-50 [&_p]:mb-0">
      <section className="bg-gradient-to-br from-primary to-primary-dark text-neutral-white">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
          <h1 className="text-3xl font-bold sm:text-4xl">
            Agendar atendimento
          </h1>
          <p className="mt-3 text-base leading-relaxed text-neutral-white/90 sm:text-lg">
            Escolha o dia e o horário de sua preferência. O escritório confirma
            pelo WhatsApp. Presencial em Caxias do Sul ou online para todo o RS.
          </p>
          <p className="mt-2 text-sm text-neutral-white/80">{HORARIO_TEXTO}</p>
        </div>
      </section>

      <div
        id="agendamento"
        className="mx-auto max-w-3xl scroll-mt-24 px-4 py-8 sm:px-6 sm:py-12"
      >
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
          <AgendamentoComponent />
        </div>

        <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="font-semibold text-gray-900">
              Prefere combinar pelo WhatsApp?
            </p>
            <p className="mt-1 text-sm text-gray-700">
              É só enviar uma mensagem com o melhor dia e horário para você.
            </p>
          </div>
          <BotaoWhatsApp
            tom="sobre-claro"
            peso="secundario"
            location="booking_page_alt"
            className="mt-4 w-full shrink-0 sm:mt-0 sm:w-auto"
          />
        </div>

        <p className="mt-6 text-center text-xs text-gray-600">
          Dra. Karine Paulino · {OAB}. O agendamento pelo site não constitui,
          por si só, orientação jurídica formal.
        </p>
      </div>
    </div>
  );
}
