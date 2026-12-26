import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  ANO_INICIO_ADVOCACIA,
  ESCRITORIO_ABERTURA,
  FORMACAO,
  FORMACAO_POS_TEXTO,
  FOTO_KARINE_SOBRE,
  OAB,
} from "@/data/escritorio";

/**
 * "Sobre a Dra. Karine" na Home: foto, formação real e OAB, com link para
 * /quem-somos. Componente de servidor (o vídeo com autoplay saiu da Home:
 * pesava no 4G e escondia o texto até o JavaScript carregar).
 */
export default function AboutSection() {
  return (
    <section
      aria-labelledby="sobre-titulo"
      className="[&_p]:mb-0 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 sm:px-6 md:grid-cols-[280px_minmax(0,1fr)] md:gap-12 lg:grid-cols-[340px_minmax(0,1fr)] lg:px-8">
        <figure className="relative mx-auto aspect-[4/5] w-full max-w-[260px] overflow-hidden rounded-xl shadow-lg md:max-w-none">
          <Image
            src={FOTO_KARINE_SOBRE.path}
            alt="Retrato da Dra. Karine Paulino"
            fill
            sizes="(min-width: 1024px) 340px, (min-width: 768px) 280px, 260px"
            className="object-cover object-top"
          />
        </figure>

        <div>
          <h2
            id="sobre-titulo"
            className="text-2xl font-bold text-gray-900 sm:text-3xl"
          >
            Sobre a Dra. Karine Paulino
          </h2>
          <p className="mt-4 leading-relaxed text-gray-700 sm:text-lg">
            Advogada inscrita na {OAB}, na advocacia desde{" "}
            {ANO_INICIO_ADVOCACIA}, com atuação principal em Direito do
            Trabalho. Graduada em {FORMACAO.graduacao} pela{" "}
            {FORMACAO.instituicaoGraduacao}. {FORMACAO_POS_TEXTO}.
          </p>
          <p className="mt-4 leading-relaxed text-gray-700 sm:text-lg">
            Atua em reclamações trabalhistas, defesas e acordos, e orienta
            trabalhadores e empresas de forma preventiva. O escritório, em
            Caxias do Sul desde {ESCRITORIO_ABERTURA.texto}, também atende
            questões de Família, Previdenciário, Cível e Penal.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-neutral-cream px-4 py-3">
              <dt className="text-gray-600">Registro</dt>
              <dd className="font-semibold text-gray-900">{OAB}</dd>
            </div>
            <div className="rounded-lg bg-neutral-cream px-4 py-3">
              <dt className="text-gray-600">Graduação</dt>
              <dd className="font-semibold text-gray-900">Direito (FSG)</dd>
            </div>
            <div className="rounded-lg bg-neutral-cream px-4 py-3">
              <dt className="text-gray-600">Pós-graduações</dt>
              <dd className="font-semibold text-gray-900">
                {FORMACAO.posGraduacoes.length} na área trabalhista
              </dd>
            </div>
          </dl>

          <Link
            href="/quem-somos"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-lg border-2 border-primary px-6 py-3 font-semibold text-primary hover:bg-neutral-cream"
          >
            Conhecer a trajetória
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
