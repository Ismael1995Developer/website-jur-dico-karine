import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  SERVICOS_POR_AREA,
  type AreaComSubpaginas,
} from "@/data/servicos-por-area";

/**
 * Links internos de uma página de área para as próprias subpáginas de
 * serviço. Lista sóbria, informativa, sem chamada comercial.
 */
export default function ServicosDaArea({
  area,
  titulo = "Assuntos desta área",
}: {
  area: AreaComSubpaginas;
  titulo?: string;
}) {
  const subpaginas = SERVICOS_POR_AREA[area];

  return (
    <section
      aria-labelledby={`servicos-${area}-titulo`}
      className="bg-white py-12 sm:py-16 [&_p]:mb-0"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <h2
          id={`servicos-${area}-titulo`}
          className="text-2xl font-bold text-gray-900 sm:text-3xl"
        >
          {titulo}
        </h2>
        <p className="mt-2 text-gray-700">
          Páginas com informações sobre cada tipo de atendimento.
        </p>
        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subpaginas.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                data-track="service-card"
                data-track-location={`area_${area}_subpaginas`}
                className="group flex h-full items-start justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 no-underline transition-colors hover:border-primary"
              >
                <span>
                  <span className="block font-semibold text-gray-900 group-hover:text-primary">
                    {s.titulo}
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-gray-700">
                    {s.resumo}
                  </span>
                </span>
                <ChevronRight
                  className="mt-0.5 h-5 w-5 shrink-0 text-gray-500 group-hover:text-primary"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
