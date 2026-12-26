"use client";

import { usePathname } from "next/navigation";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { ROTULO_WHATSAPP, whatsappUrl } from "@/config/cta";
import { isRotaInterna } from "@/lib/analytics";

/**
 * Botão fixo e discreto de WhatsApp (mobile e desktop).
 *
 * Fica no canto inferior esquerdo para não disputar espaço com o assistente
 * virtual (canto direito). Sem animação nem popup. O clique vira o evento
 * `whatsapp_click` com location `floating_button` (lib/analytics.ts).
 */
export default function WhatsAppFlutuante() {
  const pathname = usePathname();
  if (isRotaInterna(pathname)) return null;

  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noopener noreferrer"
      data-track-location="floating_button"
      aria-label={`${ROTULO_WHATSAPP} (abre em nova aba)`}
      title={ROTULO_WHATSAPP}
      className="fixed bottom-4 left-4 md:bottom-6 md:left-6 z-40 flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-full bg-[#1f9d55] text-white shadow-md transition-colors hover:bg-[#178048] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1f9d55]"
    >
      <WhatsAppIcon className="h-6 w-6 md:h-7 md:w-7" />
    </a>
  );
}
