import Link from "next/link";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { ROTULO_AGENDAR, ROTULO_WHATSAPP, whatsappUrl } from "@/config/cta";
import { HORARIO_TEXTO } from "@/config/horario";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import { OAB } from "@/data/escritorio";

/**
 * Card discreto de contato para a lateral do blog. Informativo, sem apelo
 * de urgência (Provimento 205/2021). Sem hooks: serve em páginas de
 * servidor e dentro de componentes de cliente.
 */
export default function BlogContatoCard({
  location = "blog_sidebar",
}: {
  location?: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 [&_p]:mb-0">
      <p className="text-base font-bold text-gray-900">
        Tem uma dúvida sobre o seu caso?
      </p>
      <p className="mt-2 text-sm leading-relaxed text-gray-700">
        Os artigos são informativos. Para orientação sobre a sua situação, fale
        com a Dra. Karine Paulino ({OAB}).
      </p>
      <a
        href={whatsappUrl()}
        target="_blank"
        rel="noopener noreferrer"
        data-track-location={location}
        className="mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#1f7a46] px-4 py-3 text-sm font-semibold text-neutral-white no-underline hover:bg-[#186238]"
      >
        <WhatsAppIcon className="h-5 w-5" />
        {ROTULO_WHATSAPP}
        <span className="sr-only">(abre em nova aba)</span>
      </a>
      <Link
        href={APPOINTMENT_LINK}
        data-track-location={location}
        className="mt-2 flex min-h-[44px] items-center justify-center rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-900 no-underline hover:border-primary"
      >
        {ROTULO_AGENDAR}
      </Link>
      <p className="mt-3 text-center text-xs text-gray-600">{HORARIO_TEXTO}</p>
    </div>
  );
}
