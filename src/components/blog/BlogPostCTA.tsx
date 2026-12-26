import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BotaoAgendar, BotaoWhatsApp } from "@/components/ui/BotoesContato";
import { paginaRelacionadaAoPost } from "@/lib/blog";

/**
 * Bloco discreto e informativo no fim do artigo: link para a área de atuação
 * relacionada (e para Caxias do Sul nos temas trabalhistas) e os dois botões
 * de contato. Sem promessa de resultado (OAB).
 */
export default function BlogPostCTA({ category }: { category: string }) {
  const pagina = paginaRelacionadaAoPost(category);
  const trabalhista = pagina.href === "/servicos/trabalho";

  return (
    <aside
      className="mt-8 rounded-xl border border-gray-200 bg-neutral-cream p-6 md:p-8 [&_p]:mb-0"
      aria-label="Atendimento jurídico"
      data-track-location="blog_post_cta"
    >
      <h2 className="text-lg font-bold text-gray-900">
        Tem uma dúvida sobre este tema?
      </h2>
      <p className="mt-2 leading-relaxed text-gray-700">
        Este artigo é informativo e não substitui a análise do seu caso. Para
        orientação individual, o atendimento pode ser presencial em Caxias do
        Sul ou online.
      </p>

      <ul className="mt-4 space-y-2 text-sm">
        <li>
          <Link
            href={pagina.href}
            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
          >
            Saiba mais sobre {pagina.rotulo}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </li>
        {trabalhista && (
          <li>
            <Link
              href="/atuacao/caxias-do-sul"
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              Advocacia trabalhista em Caxias do Sul
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </li>
        )}
      </ul>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <BotaoWhatsApp peso="principal" location="blog_post_cta" />
        <BotaoAgendar peso="secundario" location="blog_post_cta" />
      </div>
    </aside>
  );
}
