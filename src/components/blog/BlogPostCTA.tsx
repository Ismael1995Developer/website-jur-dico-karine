import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import WhatsAppIcon from "@/components/ui/WhatsAppIcon";
import { ROTULO_AGENDAR, ROTULO_WHATSAPP, whatsappUrl } from "@/config/cta";
import { paginaRelacionadaAoPost } from "@/lib/blog";

/**
 * Bloco discreto e informativo no fim do artigo: link para a área de atuação
 * relacionada (e para Caxias do Sul nos temas trabalhistas) e botões sóbrios
 * de agendamento e WhatsApp. Sem promessa de resultado (OAB).
 */
export default function BlogPostCTA({ category }: { category: string }) {
  const pagina = paginaRelacionadaAoPost(category);
  const trabalhista = pagina.href === "/servicos/trabalho";

  return (
    <aside
      className="mt-8 rounded-xl border border-gray-200 bg-white p-6 md:p-8"
      aria-label="Atendimento jurídico"
      data-track-location="blog_post_cta"
    >
      <h2 className="text-lg font-semibold text-gray-900">
        Tem uma dúvida sobre este tema?
      </h2>
      <p className="mt-2 text-gray-600">
        Este artigo é informativo e não substitui a análise do seu caso. Para
        orientação individual, você pode agendar um atendimento presencial em
        Caxias do Sul ou online.
      </p>

      <ul className="mt-4 space-y-2 text-sm">
        <li>
          <Link
            href={pagina.href}
            className="inline-flex items-center gap-1.5 font-medium text-primary-dark hover:underline"
          >
            Saiba mais sobre {pagina.rotulo}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </li>
        {trabalhista && (
          <li>
            <Link
              href="/atuacao/caxias-do-sul"
              className="inline-flex items-center gap-1.5 font-medium text-primary-dark hover:underline"
            >
              Advocacia trabalhista em Caxias do Sul
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </li>
        )}
      </ul>

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <Link
          href="/agendamento"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-white hover:bg-primary-dark"
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          {ROTULO_AGENDAR}
        </Link>
        <a
          href={whatsappUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-5 py-3 font-semibold text-gray-800 hover:bg-gray-50"
        >
          <WhatsAppIcon className="h-5 w-5" />
          {ROTULO_WHATSAPP}
        </a>
      </div>
    </aside>
  );
}
