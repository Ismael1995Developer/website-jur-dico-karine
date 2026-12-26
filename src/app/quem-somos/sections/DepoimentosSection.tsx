import Image from "next/image";
import { Star, Quote } from "lucide-react";
import { depoimentos, REVIEWS_AGGREGATE } from "@/data/depoimentos";

function Stars({ rating }: { rating: number }) {
  return (
    <div
      className="flex items-center gap-0.5"
      aria-label={`Nota ${rating} de 5`}
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`w-4 h-4 ${
            i < Math.round(rating)
              ? "fill-yellow-400 text-yellow-400"
              : "text-gray-300"
          }`}
        />
      ))}
    </div>
  );
}

export default function DepoimentosSection() {
  // Só renderiza quando houver avaliações REAIS cadastradas em data/depoimentos.ts
  if (depoimentos.length === 0) return null;

  // Sem JSON-LD de avaliações (AggregateRating/Review): avaliações do próprio
  // negócio publicadas no próprio site não são elegíveis a rich snippet no
  // Google e a nota em destaque não combina com a sobriedade exigida pela OAB.

  return (
    <section className="py-20 bg-gray-50" aria-labelledby="depoimentos-titulo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2
            id="depoimentos-titulo"
            className="text-3xl md:text-4xl font-bold text-gray-900 mb-4"
          >
            O Que Dizem Nossos Clientes
          </h2>
          {REVIEWS_AGGREGATE && (
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-2">
                <Stars rating={REVIEWS_AGGREGATE.ratingValue} />
                <span className="text-lg font-semibold text-gray-900">
                  {REVIEWS_AGGREGATE.ratingValue.toFixed(1).replace(".", ",")}
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Baseado em {REVIEWS_AGGREGATE.reviewCount} avaliações no Google
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {depoimentos.map((d, index) => (
            <div
              key={index}
              className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm flex flex-col"
            >
              <Quote className="w-8 h-8 text-primary/20 mb-3" />
              <p className="text-gray-700 leading-relaxed flex-1">{d.text}</p>
              <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-3">
                {d.photo ? (
                  <Image
                    src={d.photo}
                    alt={`Foto de ${d.author}`}
                    width={44}
                    height={44}
                    className="w-11 h-11 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <span className="text-primary font-bold text-sm">
                      {d.author.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
                <div>
                  <Stars rating={d.rating} />
                  <p className="mt-0.5 font-semibold text-gray-900 text-sm">
                    {d.author}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
