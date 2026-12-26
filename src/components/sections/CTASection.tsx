import { Clock } from "lucide-react";
import { BotaoAgendar, BotaoWhatsApp } from "@/components/ui/BotoesContato";
import { HORARIO_TEXTO } from "@/config/horario";

interface CTASectionProps {
  titulo?: string;
  texto?: string;
  /** Prefixo do `location` dos cliques no GA4. */
  location?: string;
}

/**
 * Chamada final para contato: WhatsApp (principal) e agendamento, com o
 * horário de atendimento. Tom sóbrio, sem urgência ou promessa de resultado
 * (Provimento 205/2021). Componente de servidor.
 */
export default function CTASection({
  titulo = "Quer conversar sobre a sua situação?",
  texto = "Fale com o escritório pelo WhatsApp ou agende um atendimento, presencial em Caxias do Sul ou online.",
  location = "cta_final",
}: CTASectionProps) {
  return (
    <section
      aria-labelledby={`${location}-titulo`}
      className="[&_p]:mb-0 bg-gradient-to-br from-primary to-primary-dark py-14 text-neutral-white sm:py-16"
    >
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2
          id={`${location}-titulo`}
          className="text-2xl font-bold sm:text-3xl"
        >
          {titulo}
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-neutral-white/90 sm:text-lg">
          {texto}
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <BotaoWhatsApp
            tom="sobre-escuro"
            peso="principal"
            location={location}
          />
          <BotaoAgendar
            tom="sobre-escuro"
            peso="secundario"
            location={location}
          />
        </div>
        <p className="mt-5 inline-flex items-center gap-2 text-sm text-neutral-white/80">
          <Clock className="h-4 w-4" aria-hidden="true" />
          {HORARIO_TEXTO}
        </p>
      </div>
    </section>
  );
}
