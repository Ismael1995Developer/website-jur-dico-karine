import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  Star,
} from "lucide-react";
import { servicosTrabalhistas } from "@/data/cidades";
import {
  FOTO_KARINE,
  OAB,
  OFFICE_ADDRESS_TEXT,
  SITE_URL,
} from "@/data/escritorio";
import { AVALIACOES_GOOGLE, formatarNota } from "@/data/avaliacoes-google";
import { HORARIO_TEXTO } from "@/config/horario";
import LocalBusinessSchema from "@/components/structured-data/LocalBusinessSchema";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import { faqsCidades, getFAQSchema } from "@/data/faqs-cidades";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import ComoFunciona from "@/components/sections/ComoFunciona";
import CTASection from "@/components/sections/CTASection";
import FAQ from "@/components/FAQ";
import { BotaoAgendar, BotaoWhatsApp } from "@/components/ui/BotoesContato";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

export interface CidadeInfo {
  nome: string;
  nomeCompleto: string;
  titulo: string;
  /** <title> da página (mesmo texto vai para o WebPage schema). */
  tituloSeo: string;
  /** Meta description da página. */
  descricao: string;
  contexto: string;
  regiao?: string;
  setores?: string[];
  demandasComuns?: string[];
}

interface CidadeTemplateProps {
  cidade: CidadeInfo;
  slug: string;
}

/**
 * Página de cidade (/atuacao/*), pensada para leitura no celular: blocos
 * curtos em cartões e listas, foto da Dra. Karine integrada ao topo,
 * "como funciona" com 3 passos, dúvidas em acordeão e artigos relacionados
 * do blog no fim. Componente de servidor.
 *
 * O escritório físico fica em Caxias do Sul; nas demais cidades o
 * atendimento é online (Provimento 205/2021: sem sugerir sede local).
 */
export default function CidadeTemplate({ cidade, slug }: CidadeTemplateProps) {
  const faqs = faqsCidades[slug as keyof typeof faqsCidades] || [];
  const faqSchema = getFAQSchema(slug);
  const isSede = slug === "caxias-do-sul";
  const modalidade = isSede
    ? "Atendimento presencial no escritório e online"
    : `Atendimento online para ${cidade.nome} e presencial no escritório em Caxias do Sul`;

  // Situações em destaque: as típicas da cidade; se não houver, a lista geral.
  const temDemandas = Boolean(cidade.demandasComuns?.length);
  const situacoes = temDemandas
    ? (cidade.demandasComuns ?? [])
    : servicosTrabalhistas;
  const outras = temDemandas ? servicosTrabalhistas : [];

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "Atuação",
        item: `${SITE_URL}/#cidades-atuacao`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: cidade.nome,
        item: `${SITE_URL}/atuacao/${slug}`,
      },
    ],
  };

  const mensagemWhatsApp = `Olá! Sou de ${cidade.nome} e gostaria de agendar um atendimento.`;

  return (
    <>
      <LocalBusinessSchema cidade={cidade.nome} cidadeSlug={slug} />
      <WebPageSchema
        url={`${SITE_URL}/atuacao/${slug}`}
        name={cidade.tituloSeo}
        description={cidade.descricao}
      />
      {faqs.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <div className="[&_p]:mb-0">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="border-b border-gray-200 bg-white"
        >
          <ol className="mx-auto flex max-w-6xl items-center gap-1.5 px-4 py-3 text-sm sm:px-6 lg:px-8">
            <li>
              <Link href="/" className="text-gray-700 hover:text-primary">
                Home
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="h-4 w-4 text-gray-500" />
            </li>
            <li>
              <Link
                href="/#cidades-atuacao"
                className="text-gray-700 hover:text-primary"
              >
                Atuação
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="h-4 w-4 text-gray-500" />
            </li>
            <li aria-current="page" className="font-semibold text-gray-900">
              {cidade.nome}
            </li>
          </ol>
        </nav>

        {/* Topo: mesma lógica da Home (miniatura no celular, retrato no desktop) */}
        <section
          aria-labelledby="cidade-titulo"
          className="bg-gradient-to-br from-primary via-primary to-primary-dark text-neutral-white"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-[88px_minmax(0,1fr)] items-center gap-x-4 gap-y-6 px-4 pb-10 pt-6 sm:grid-cols-[112px_minmax(0,1fr)] sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-16 lg:px-8 lg:py-16">
            <figure className="relative col-start-1 row-start-1 aspect-[4/5] w-full overflow-hidden rounded-xl ring-2 ring-neutral-white/30 lg:col-start-2 lg:row-span-2 lg:rounded-2xl lg:shadow-2xl">
              <Image
                src={FOTO_KARINE.path}
                alt={`Dra. Karine Paulino, advogada com atendimento para ${cidade.nome}/RS`}
                fill
                priority
                sizes="(min-width: 1024px) 340px, (min-width: 640px) 112px, 88px"
                className="object-cover object-top"
              />
            </figure>

            <div className="col-start-2 row-start-1 lg:col-start-1 lg:self-end">
              <p className="text-lg font-semibold sm:text-xl">
                Dra. Karine Paulino
              </p>
              <p className="mt-0.5 text-sm text-neutral-white/80 sm:text-base">
                Advogada · {OAB}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-sm">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {isSede ? "Escritório em" : "Atendimento para"}{" "}
                {cidade.nomeCompleto}
              </p>
            </div>

            <div className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-1 lg:self-start">
              <h1
                id="cidade-titulo"
                className="text-[1.75rem] font-bold leading-tight sm:text-4xl lg:text-5xl"
              >
                {cidade.titulo}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-neutral-white/90 sm:text-lg">
                Atuação em Direito do Trabalho para quem trabalha em{" "}
                {cidade.nome}
                {cidade.regiao ? `, na ${cidade.regiao}` : ""}. {modalidade},
                com orientação jurídica clara em cada etapa.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <BotaoWhatsApp
                  tom="sobre-escuro"
                  peso="principal"
                  location="city_page_hero"
                  mensagem={mensagemWhatsApp}
                />
                <BotaoAgendar
                  tom="sobre-escuro"
                  peso="secundario"
                  location="city_page_hero"
                />
              </div>
              <a
                href={AVALIACOES_GOOGLE.perfilUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-track-location="city_page_google_rating"
                className="mt-5 inline-flex items-center gap-1.5 text-sm text-neutral-white/90 no-underline hover:underline"
              >
                <Star
                  className="h-4 w-4 fill-secondary text-secondary"
                  aria-hidden="true"
                />
                {formatarNota(AVALIACOES_GOOGLE.nota)} ·{" "}
                {AVALIACOES_GOOGLE.total} avaliações no Google
                <span className="sr-only">(abre em nova aba)</span>
              </a>
            </div>
          </div>
        </section>

        {/* Principais situações atendidas */}
        <section
          aria-labelledby="situacoes-titulo"
          className="bg-white py-14 sm:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <h2
              id="situacoes-titulo"
              className="text-2xl font-bold text-gray-900 sm:text-3xl"
            >
              Principais situações atendidas
            </h2>
            <p className="mt-2 max-w-2xl text-gray-700">
              {temDemandas
                ? `Questões trabalhistas que aparecem com frequência em ${cidade.nome}.`
                : `Questões trabalhistas de quem trabalha em ${cidade.nome} e região.`}
            </p>

            <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              {situacoes.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-xl border border-gray-200 bg-neutral-cream p-4"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="text-gray-900">{item}</span>
                </li>
              ))}
            </ul>

            {outras.length > 0 && (
              <div className="mt-8">
                <p className="text-sm font-semibold text-gray-900">
                  Outras situações em Direito do Trabalho
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {outras.map((item) => (
                    <li
                      key={item}
                      className="rounded-full border border-gray-300 px-3 py-1.5 text-sm text-gray-800"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {cidade.setores && cidade.setores.length > 0 && (
              <div className="mt-8">
                <p className="text-sm font-semibold text-gray-900">
                  Setores da economia local
                  {cidade.regiao ? ` (${cidade.regiao})` : ""}
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {cidade.setores.map((setor) => (
                    <li
                      key={setor}
                      className="rounded-full bg-gray-100 px-3 py-1.5 text-sm text-gray-800"
                    >
                      {setor}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Link
              href="/servicos/trabalho"
              className="mt-8 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              Ver os serviços de Direito do Trabalho
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <ComoFunciona
          cidade={isSede ? undefined : cidade.nome}
          titulo={
            isSede ? "Como funciona o atendimento em Caxias do Sul" : undefined
          }
        />

        {/* Contexto da cidade + contato */}
        <section
          aria-labelledby="contexto-titulo"
          className="bg-white py-14 sm:py-16"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
            <div>
              <h2
                id="contexto-titulo"
                className="text-2xl font-bold text-gray-900 sm:text-3xl"
              >
                Direito do Trabalho em {cidade.nome}
              </h2>
              <p className="mt-4 max-w-prose leading-relaxed text-gray-700 sm:text-lg">
                {cidade.contexto}
              </p>
            </div>

            <aside className="h-fit rounded-xl border border-gray-200 bg-neutral-cream p-5">
              <h3 className="text-lg font-bold text-gray-900">Contato</h3>
              <ul className="mt-4 space-y-3 text-sm text-gray-800">
                <li className="flex gap-2">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {OFFICE_ADDRESS_TEXT}
                    <span className="mt-1 block text-gray-600">
                      {modalidade}
                    </span>
                  </span>
                </li>
                <li className="flex gap-2">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>{HORARIO_TEXTO}</span>
                </li>
              </ul>
              <BotaoWhatsApp
                tom="sobre-claro"
                peso="principal"
                location="city_page_contact"
                mensagem={mensagemWhatsApp}
                className="mt-5 w-full"
              />
            </aside>
          </div>
        </section>

        {faqs.length > 0 && (
          <FAQ
            faqs={faqs}
            title="Dúvidas frequentes"
            description={`Sobre o atendimento trabalhista para ${cidade.nome}.`}
          />
        )}

        <ArtigosRecentes
          titulo="Artigos relacionados"
          descricao="Conteúdo informativo sobre Direito do Trabalho."
          categorias={CATEGORIAS_POR_AREA.trabalho}
          fundo="branco"
        />

        <CTASection
          titulo={`Quer conversar sobre a sua situação em ${cidade.nome}?`}
          texto={
            isSede
              ? "Fale pelo WhatsApp ou agende um atendimento no escritório ou online."
              : `Fale pelo WhatsApp ou agende um atendimento online. Se preferir, o atendimento também pode ser presencial em Caxias do Sul.`
          }
          location="city_page_cta"
        />
      </div>
    </>
  );
}
