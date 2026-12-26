import { ExternalLink, Star } from "lucide-react";
import { AVALIACOES_GOOGLE, formatarNota } from "@/data/avaliacoes-google";

interface AvaliacoesGoogleProps {
  /** Vira o `location` do clique no GA4 (data-track-location). */
  location?: string;
  fundo?: "creme" | "cinza" | "branco";
}

const FUNDOS = {
  creme: "bg-neutral-cream",
  cinza: "bg-gray-50",
  branco: "bg-white",
} as const;

/**
 * Resumo das avaliações públicas no Google: nota, total e link para o perfil.
 * Usado na Home e em /quem-somos.
 *
 * Sem textos de depoimentos, nomes de clientes ou resultados de casos
 * (Provimento 205/2021 da OAB e CED, art. 42, IV) e sem JSON-LD de avaliação.
 * Os números ficam em src/data/avaliacoes-google.ts.
 */
export default function AvaliacoesGoogleSection({
  location = "google_reviews",
  fundo = "cinza",
}: AvaliacoesGoogleProps) {
  const { nota, total, perfilUrl } = AVALIACOES_GOOGLE;
  const notaTexto = formatarNota(nota);

  return (
    <section
      className={`[&_p]:mb-0 py-14 sm:py-20 ${FUNDOS[fundo]}`}
      aria-labelledby="avaliacoes-google-titulo"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center shadow-sm sm:px-10">
          <h2
            id="avaliacoes-google-titulo"
            className="text-2xl font-bold text-gray-900 sm:text-3xl"
          >
            Avaliações públicas no Google
          </h2>

          <p className="mt-6 flex items-center justify-center gap-2">
            <span className="flex" aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => (
                <Star
                  key={i}
                  className="h-6 w-6 fill-secondary text-secondary"
                />
              ))}
            </span>
            <span className="text-4xl font-bold text-gray-900">
              {notaTexto}
            </span>
            <span className="sr-only">de 5</span>
          </p>
          <p className="mt-2 text-gray-700">
            {total} avaliações de clientes no Perfil da Empresa no Google
          </p>

          <a
            href={perfilUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-track-location={location}
            className="mt-8 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-neutral-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Ver avaliações no Google
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
