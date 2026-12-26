import Link from "next/link";
import { CalendarDays } from "lucide-react";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import {
  ROTULO_AGENDAR,
  ROTULO_WHATSAPP,
  WHATSAPP_MENSAGEM_PADRAO,
  whatsappUrl,
} from "@/config/cta";
import { cn } from "@/lib/utils";

/**
 * Os dois botões de contato do site, com o mesmo rótulo em todo lugar
 * (config/cta.ts). Componentes de servidor: o clique é medido pelo listener
 * delegado de lib/analytics.ts (whatsapp_click / schedule_click), usando
 * `data-track-location` quando informado.
 *
 * Tons:
 * - "sobre-escuro": para fundos vinho/escuros (Hero, chamadas finais);
 * - "sobre-claro": para fundos brancos/creme.
 */
type Tom = "sobre-escuro" | "sobre-claro";

interface BotaoProps {
  tom?: Tom;
  /** "principal" = preenchido; "secundario" = contorno. */
  peso?: "principal" | "secundario";
  location?: string;
  className?: string;
}

const BASE =
  "no-underline inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-6 py-3 text-base font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

const ESTILOS: Record<Tom, Record<"principal" | "secundario", string>> = {
  "sobre-escuro": {
    principal:
      "bg-white text-primary-dark hover:bg-neutral-cream focus-visible:ring-white focus-visible:ring-offset-primary",
    secundario:
      "border-2 border-white/80 text-neutral-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-primary",
  },
  "sobre-claro": {
    principal:
      "bg-primary text-neutral-white hover:bg-primary-dark focus-visible:ring-primary",
    secundario:
      "border-2 border-primary text-primary hover:bg-neutral-cream focus-visible:ring-primary",
  },
};

export function BotaoWhatsApp({
  tom = "sobre-claro",
  peso = "principal",
  location,
  className,
  mensagem = WHATSAPP_MENSAGEM_PADRAO,
}: BotaoProps & { mensagem?: string }) {
  return (
    <a
      href={whatsappUrl(mensagem)}
      target="_blank"
      rel="noopener noreferrer"
      data-track-location={location}
      className={cn(BASE, ESTILOS[tom][peso], className)}
    >
      <WhatsAppIcon className="h-5 w-5 shrink-0" />
      {ROTULO_WHATSAPP}
      <span className="sr-only">(abre em nova aba)</span>
    </a>
  );
}

export function BotaoAgendar({
  tom = "sobre-claro",
  peso = "secundario",
  location,
  className,
}: BotaoProps) {
  return (
    <Link
      href={APPOINTMENT_LINK}
      data-track-location={location}
      className={cn(BASE, ESTILOS[tom][peso], className)}
    >
      <CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" />
      {ROTULO_AGENDAR}
    </Link>
  );
}
