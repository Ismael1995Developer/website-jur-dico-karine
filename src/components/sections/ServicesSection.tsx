import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { services } from "@/data/services";

// Ordem de exibição: área principal primeiro.
const ORDEM = [
  "trabalho",
  "familia",
  "previdenciario",
  "civel",
  "penal",
  "empresarial",
];

/**
 * Áreas de atuação da Home: cartões curtos e inteiros clicáveis, com resumo
 * de 1–2 linhas e link direto para a página de cada área. Componente de
 * servidor, sem animação de entrada. `data-track="service-card"` gera o
 * evento `service_card_click` (lib/analytics.ts).
 */
export default function ServicesSection() {
  const areas = ORDEM.map((id) => services.find((s) => s.id === id)).filter(
    (s): s is (typeof services)[number] => Boolean(s),
  );

  return (
    <section
      id="areas-de-atuacao"
      aria-labelledby="areas-titulo"
      className="[&_p]:mb-0 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="areas-titulo"
              className="text-2xl font-bold text-gray-900 sm:text-3xl"
            >
              Áreas de atuação
            </h2>
            <p className="mt-2 max-w-2xl text-gray-700">
              Atuação principal em Direito do Trabalho, com atendimento também
              em outras áreas do dia a dia.
            </p>
          </div>
          <Link
            href="/servicos"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Ver todos os serviços
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {areas.map((area) => (
            <li key={area.id}>
              <Link
                href={area.href}
                data-track="service-card"
                className="group flex h-full items-start gap-4 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-primary/40 hover:bg-neutral-cream sm:p-5"
              >
                <Image
                  src={area.icon}
                  alt=""
                  width={48}
                  height={48}
                  className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-gray-900 sm:text-lg">
                      {area.nome}
                    </span>
                    <ChevronRight
                      className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-gray-700">
                    {area.resumo}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
