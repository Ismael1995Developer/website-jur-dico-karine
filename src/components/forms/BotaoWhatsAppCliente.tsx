import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { ROTULO_WHATSAPP, whatsappUrl } from "@/config/cta";

/**
 * Botão de WhatsApp para usar dentro de componentes de cliente (formulários),
 * em fundo claro. Mesmo rótulo e destino do resto do site.
 */
export function BotaoWhatsAppCliente({
  location,
  mensagem,
}: {
  location: string;
  mensagem?: string;
}) {
  return (
    <a
      href={whatsappUrl(mensagem)}
      target="_blank"
      rel="noopener noreferrer"
      data-track-location={location}
      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#1f7a46] px-6 py-3 font-semibold text-neutral-white no-underline hover:bg-[#186238]"
    >
      <WhatsAppIcon className="h-5 w-5" />
      {ROTULO_WHATSAPP}
      <span className="sr-only">(abre em nova aba)</span>
    </a>
  );
}
