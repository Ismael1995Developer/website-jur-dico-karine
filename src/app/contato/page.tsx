import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock, Mail, MapPin, Phone } from "lucide-react";
import ContactForm from "@/components/ContactForm";
import { BotaoWhatsApp } from "@/components/ui/BotoesContato";
import { generateSEOMetadata } from "@/components/SEO";
import { HORARIO_TEXTO } from "@/config/horario";
import { ROTULO_AGENDAR } from "@/config/cta";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import { EMAIL, OAB, OFFICE_ADDRESS_TEXT } from "@/data/escritorio";

export const metadata: Metadata = generateSEOMetadata({
  title: "Contato | Dra. Karine Paulino, advogada em Caxias do Sul",
  description:
    "Fale com o escritório da Dra. Karine Paulino pelo WhatsApp, telefone ou formulário. Atendimento presencial em Caxias do Sul e online para todo o RS. OAB/RS 137.760.",
  keywords: [
    "contato advogada Caxias do Sul",
    "advogada trabalhista Caxias do Sul",
    "consulta jurídica",
    "Dra. Karine Paulino",
  ],
  canonical: "/contato",
});

/**
 * /contato: o WhatsApp como caminho mais rápido, logo no topo, e um
 * formulário curto (nome, WhatsApp, assunto e descrição opcional).
 */
export default function ContatoPage() {
  return (
    <div className="bg-gray-50 [&_p]:mb-0">
      <section className="bg-gradient-to-br from-primary to-primary-dark text-neutral-white">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <h1 className="text-3xl font-bold sm:text-4xl">Contato</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-neutral-white/90 sm:text-lg">
            Conte brevemente a sua situação e o escritório retorna pelo WhatsApp
            ou telefone. Atendimento presencial em Caxias do Sul e online para
            todo o RS.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-8 lg:py-14">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-6 rounded-lg bg-neutral-cream p-4">
            <p className="font-semibold text-gray-900">Prefere agilidade?</p>
            <p className="mt-1 text-sm text-gray-700">
              Você também pode falar direto pelo WhatsApp.
            </p>
            <BotaoWhatsApp
              tom="sobre-claro"
              peso="secundario"
              location="contact_page_top"
              className="mt-3 w-full sm:w-auto"
            />
          </div>

          <h2 className="text-xl font-bold text-gray-900">
            Ou envie uma mensagem
          </h2>
          <p className="mb-6 mt-1 text-sm text-gray-700">
            Leva menos de um minuto. Retorno em até 24 horas, no horário de
            atendimento.
          </p>
          <ContactForm />
        </div>

        <aside className="space-y-4" aria-label="Outras formas de contato">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-bold text-gray-900">
              Horário de atendimento
            </h2>
            <p className="mt-2 flex gap-2 text-sm text-gray-700">
              <Clock
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              {HORARIO_TEXTO}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              Mensagens fora desse horário são respondidas no próximo dia útil.
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-bold text-gray-900">Outros canais</h2>
            <ul className="mt-3 space-y-3 text-sm">
              <li className="flex items-center gap-2">
                <Phone
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <a href="tel:+5554992143922" className="text-gray-800">
                  (54) 99214-3922
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <a href={`mailto:${EMAIL}`} className="break-all text-gray-800">
                  {EMAIL}
                </a>
              </li>
              <li className="flex items-center gap-2 text-gray-700">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>{OFFICE_ADDRESS_TEXT}</span>
              </li>
              <li className="flex items-center gap-2">
                <CalendarDays
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <Link
                  href={APPOINTMENT_LINK}
                  className="font-semibold text-primary"
                >
                  {ROTULO_AGENDAR}
                </Link>
              </li>
            </ul>
          </div>

          <p className="px-1 text-xs leading-relaxed text-gray-600">
            Dra. Karine Paulino · {OAB}. O contato pelo site não constitui, por
            si só, orientação jurídica formal.
          </p>
        </aside>
      </div>
    </div>
  );
}
