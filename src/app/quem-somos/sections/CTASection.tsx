import CTASectionPadrao from "@/components/sections/CTASection";

/**
 * Chamada final de Quem somos: escritório individual (sem "equipe"), com os
 * mesmos botões e o mesmo horário do resto do site.
 */
export default function CTASection() {
  return (
    <CTASectionPadrao
      titulo="Fale com a Dra. Karine Paulino"
      texto="Converse pelo WhatsApp ou agende um atendimento, presencial em Caxias do Sul ou online."
      location="quem_somos_cta"
    />
  );
}
