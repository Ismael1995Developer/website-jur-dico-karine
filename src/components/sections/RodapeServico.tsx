import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import CTASection from "@/components/sections/CTASection";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

type Area = keyof typeof CATEGORIAS_POR_AREA;

const NOME_AREA: Record<string, string> = {
  trabalho: "Direito do Trabalho",
  familia: "Direito de Família",
  penal: "Direito Penal",
  criminal: "Direito Criminal",
  civel: "Direito Cível",
  previdenciario: "Direito Previdenciário",
  empresarial: "Direito Empresarial",
};

interface RodapeServicoProps {
  area: Area;
  /** Pergunta da chamada final, em tom informativo. */
  titulo: string;
  texto?: string;
}

/**
 * Fim padrão das páginas de serviço: 3 artigos relacionados do blog (para o
 * visitante continuar lendo) e a chamada sóbria para WhatsApp/agendamento,
 * com o horário de atendimento. Componente de servidor.
 */
export default function RodapeServico({
  area,
  titulo,
  texto,
}: RodapeServicoProps) {
  return (
    <>
      <ArtigosRecentes
        titulo="Artigos relacionados"
        descricao={`Conteúdo informativo sobre ${NOME_AREA[area] ?? "seus direitos"}.`}
        categorias={CATEGORIAS_POR_AREA[area]}
        fundo="cinza"
      />
      <CTASection
        titulo={titulo}
        texto={texto}
        location={`service_page_${area}`}
      />
    </>
  );
}
