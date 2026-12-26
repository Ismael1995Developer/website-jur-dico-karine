import { ExternalLink, Star } from "lucide-react";
import { AVALIACOES_GOOGLE, formatarNota } from "@/data/avaliacoes-google";

/**
 * Resumo das avaliações públicas no Google: nota, total e link para o perfil.
 *
 * Sem textos de depoimentos, nomes de clientes ou resultados de casos
 * (Provimento 205/2021 da OAB e CED, art. 42, IV) e sem JSON-LD de avaliação.
 * Os números ficam em src/data/avaliacoes-google.ts.
 */
export default function AvaliacoesGoogleSection() {
  const { nota, total, perfilUrl } = AVALIACOES_GOOGLE;
  const notaTexto = formatarNota(nota);

  return (
    <section
      className="py-16 md:py-20 bg-gray-50"
      aria-labelledby="avaliacoes-google-titulo"
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-6 py-10 sm:px-10 text-center">
          <h2
            id="avaliacoes-google-titulo"
            className="text-2xl md:text-3xl font-bold text-gray-900 mb-6"
          >
            Avaliações no Google
          </h2>

          <p className="flex items-center justify-center gap-2">
            <Star
              className="w-7 h-7 fill-yellow-400 text-yellow-400"
              aria-hidden="true"
            />
            <span className="text-4xl font-bold text-gray-900">
              {notaTexto}
            </span>
            <span className="sr-only">de 5</span>
          </p>
          <p className="mt-2 text-gray-600">
            {total} avaliações públicas no Google
          </p>

          <a
            href={perfilUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-lg border border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Ver avaliações no Google
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
