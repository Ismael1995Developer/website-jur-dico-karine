/**
 * Rótulos padrão das chamadas para ação do site.
 *
 * Um texto só por destino, claro e sóbrio (Provimento 205/2021 da OAB:
 * sem apelo de urgência ou promessa de resultado). Para mudar o texto de
 * todos os botões, altere aqui.
 */
export const ROTULO_AGENDAR = "Agendar atendimento";
export const ROTULO_WHATSAPP = "Falar pelo WhatsApp";

/** Número do WhatsApp do escritório (somente dígitos, com DDI). */
export const WHATSAPP_NUMERO = "5554992143922";
export const WHATSAPP_MENSAGEM_PADRAO =
  "Olá! Gostaria de agendar um atendimento.";

export function whatsappUrl(mensagem = WHATSAPP_MENSAGEM_PADRAO): string {
  return `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;
}
