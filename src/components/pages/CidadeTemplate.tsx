import Image from "next/image";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  CheckCircle,
  ChevronRight,
} from "lucide-react";
import { AgendarConsultaButton } from "@/components/ui/buttons";
import { diferenciais, servicosTrabalhistas } from "@/data/cidades";
import {
  FOTO_KARINE,
  OAB,
  OFFICE_ADDRESS_TEXT,
  SITE_URL,
} from "@/data/escritorio";
import LocalBusinessSchema from "@/components/structured-data/LocalBusinessSchema";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import { faqsCidades, getFAQSchema } from "@/data/faqs-cidades";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

interface CidadeTemplateProps {
  cidade: {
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
  };
  slug: string;
}

export default function CidadeTemplate({ cidade, slug }: CidadeTemplateProps) {
  const faqs = faqsCidades[slug as keyof typeof faqsCidades] || [];
  const faqSchema = getFAQSchema(slug);
  // O escritório físico fica em Caxias do Sul; nas demais cidades o
  // atendimento é online (Provimento 205/2021: sem sugerir sede local).
  const isSede = slug === "caxias-do-sul";
  const modalidade = isSede
    ? "Atendimento presencial e online"
    : `Atendimento online para ${cidade.nome} e presencial no escritório em Caxias do Sul`;

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://karinepaulinoadvocacia.com.br",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Atuação",
        item: "https://karinepaulinoadvocacia.com.br/#cidades-atuacao",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: cidade.nome,
        item: `https://karinepaulinoadvocacia.com.br/atuacao/${slug}`,
      },
    ],
  };

  return (
    <>
      {/* Schema Markup */}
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

      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
        {/* Breadcrumb */}
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <nav
              className="flex items-center space-x-2 text-sm"
              aria-label="Breadcrumb"
            >
              <Link
                href="/"
                className="text-gray-600 hover:text-primary transition-colors"
              >
                Home
              </Link>
              <ChevronRight className="w-4 h-4 text-gray-400" />
              <span className="text-gray-900 font-medium">{cidade.nome}</span>
            </nav>
          </div>
        </div>

        {/* Hero Section */}
        <section className="relative py-16 bg-gradient-to-r from-primary to-primary-dark text-white overflow-hidden">
          <div className="absolute inset-0 bg-white/5"></div>
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div>
                <div className="inline-flex items-center bg-white/20 text-white px-4 py-2 rounded-full mb-6">
                  <MapPin className="w-4 h-4 mr-2" />
                  Atendimento para {cidade.nomeCompleto}
                </div>
                <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                  {cidade.titulo}
                </h1>
                <p className="text-xl text-white/90 mb-8 leading-relaxed">
                  Atuação em Direito do Trabalho para quem trabalha em{" "}
                  {cidade.nome}
                  {cidade.regiao ? `, na ${cidade.regiao}` : ""}. {modalidade},
                  com orientação jurídica clara em cada etapa.
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <AgendarConsultaButton
                    variant="secondary"
                    size="lg"
                    className="bg-white text-primary-dark hover:bg-gray-100"
                    trackingContext="city-page-hero"
                    trackingLabel={cidade.nome}
                    trackingPosition="hero"
                  />
                  <Link href="/servicos/trabalho">
                    <button className="w-full sm:w-auto px-8 py-4 border-2 border-white text-white rounded-lg font-semibold hover:bg-white/10 transition-colors">
                      Ver Serviços
                    </button>
                  </Link>
                </div>
              </div>

              <div className="mx-auto w-full max-w-xs sm:max-w-sm">
                <div className="relative overflow-hidden rounded-3xl border border-white/20 shadow-2xl">
                  <Image
                    src={FOTO_KARINE.path}
                    alt={`Dra. Karine Paulino, advogada atuante em Direito do Trabalho com atendimento para ${cidade.nome}/RS`}
                    width={FOTO_KARINE.width}
                    height={FOTO_KARINE.height}
                    priority
                    sizes="(max-width: 640px) 320px, 384px"
                    className="aspect-[4/5] w-full h-auto object-cover object-top"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-5">
                    <p className="text-lg font-bold text-white">
                      Dra. Karine Paulino
                    </p>
                    <p className="text-sm text-white/90">{OAB}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Diferenciais - texto informativo (OAB) */}
        <section className="py-12 bg-white border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-8 text-center">
              Como funciona o atendimento para {cidade.nome}
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {diferenciais.map((item) => (
                <li
                  key={item}
                  className="flex items-start rounded-lg border border-gray-200 bg-gray-50 p-4"
                >
                  <CheckCircle className="w-5 h-5 text-primary mr-3 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Serviços Section */}
        <section className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
                Serviços Trabalhistas em {cidade.nome}
              </h2>
              <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                Atendimento completo para trabalhadores e empresas de{" "}
                {cidade.nome}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
              {servicosTrabalhistas.map((servico, index) => (
                <div
                  key={index}
                  className="bg-white rounded-lg p-6 border-2 border-gray-200 hover:border-primary hover:shadow-lg transition-all duration-300"
                >
                  <div className="flex items-start">
                    <CheckCircle className="w-6 h-6 text-primary mr-3 flex-shrink-0 mt-1" />
                    <h3 className="text-lg font-semibold text-gray-900">
                      {servico}
                    </h3>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-center">
              <Link href="/servicos/trabalho">
                <button className="px-8 py-4 bg-primary text-white rounded-lg font-semibold hover:bg-primary-dark transition-colors shadow-lg">
                  Ver Todos os Serviços
                </button>
              </Link>
            </div>
          </div>
        </section>

        {/* Demandas e Setores - conteúdo específico da cidade */}
        {Boolean(cidade.demandasComuns?.length || cidade.setores?.length) && (
          <section className="py-16 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                {cidade.demandasComuns && cidade.demandasComuns.length > 0 && (
                  <div>
                    <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6">
                      Demandas Trabalhistas Mais Comuns em {cidade.nome}
                    </h2>
                    <ul className="space-y-4">
                      {cidade.demandasComuns.map((demanda, index) => (
                        <li key={index} className="flex items-start">
                          <CheckCircle className="w-6 h-6 text-primary mr-3 flex-shrink-0 mt-0.5" />
                          <span className="text-gray-700 leading-relaxed">
                            {demanda}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {cidade.setores && cidade.setores.length > 0 && (
                  <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-8 border border-gray-200">
                    <h3 className="text-xl md:text-2xl font-bold text-gray-900 mb-4">
                      Setores Econômicos Atendidos em {cidade.nome}
                    </h3>
                    <p className="text-gray-600 mb-6">
                      Atuação voltada às particularidades trabalhistas dos
                      principais setores da economia local
                      {cidade.regiao ? ` da ${cidade.regiao}` : ""}.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {cidade.setores.map((setor, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center px-4 py-2 rounded-full bg-primary/10 text-primary font-medium text-sm"
                        >
                          {setor}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* FAQs Section */}
        {faqs.length > 0 && (
          <section className="py-16 bg-white">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
              <h2 className="text-3xl font-bold text-gray-900 mb-8 text-center">
                Perguntas Frequentes - Advogado Trabalhista {cidade.nome}
              </h2>
              <div className="space-y-6">
                {faqs.map((faq, index) => (
                  <div
                    key={index}
                    className="bg-gray-50 rounded-lg p-6 border border-gray-200"
                  >
                    <h3 className="text-lg font-bold text-gray-900 mb-3">
                      {faq.question}
                    </h3>
                    <p className="text-gray-700 leading-relaxed">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Sobre a Cidade */}
        <section className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              <div>
                <h2 className="text-3xl font-bold text-gray-900 mb-6">
                  Advogado Trabalhista em {cidade.nome}
                </h2>
                <div className="prose prose-lg text-gray-700">
                  <p>{cidade.contexto}</p>
                </div>
              </div>

              <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-8 border border-gray-200">
                <h3 className="text-2xl font-bold text-gray-900 mb-6">
                  Contato
                </h3>
                <div className="space-y-6">
                  <div className="flex items-start">
                    <MapPin className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">Escritório</p>
                      <p className="text-gray-600">{OFFICE_ADDRESS_TEXT}</p>
                      <p className="text-sm text-gray-500 mt-1">{modalidade}</p>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <Phone className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">WhatsApp</p>
                      <a
                        href="https://wa.me/5554992143922"
                        className="text-primary hover:text-primary-dark font-medium"
                      >
                        (54) 99214-3922
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <Mail className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">E-mail</p>
                      <a
                        href="mailto:advkarinecorreia@gmail.com"
                        className="text-primary hover:text-primary-dark break-all"
                      >
                        advkarinecorreia@gmail.com
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <Clock className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">Horário</p>
                      <p className="text-gray-600">Seg. a Sex., 9h às 18h</p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-gray-200">
                  <p className="text-sm text-gray-600">
                    <strong className="text-gray-900">OAB/RS 137.760</strong> -
                    Registro ativo na OAB
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Links contextuais para o blog */}
        <ArtigosRecentes
          titulo="Artigos sobre Direito do Trabalho"
          categorias={CATEGORIAS_POR_AREA.trabalho}
          fundo="cinza"
        />

        {/* CTA Section */}
        <section className="py-16 bg-gradient-to-r from-primary to-primary-dark text-white">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Advogado Trabalhista em {cidade.nome}
            </h2>
            <p className="text-xl text-white/90 mb-8">
              Agende um atendimento para avaliar a sua situação trabalhista
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <AgendarConsultaButton
                variant="secondary"
                size="lg"
                className="bg-white text-primary hover:bg-gray-100"
                trackingContext="city-page-cta"
                trackingLabel={cidade.nome}
                trackingPosition="cta"
              />
              <Link href="/contato">
                <button className="w-full sm:w-auto px-8 py-4 border-2 border-white text-white rounded-lg font-semibold hover:bg-white/10 transition-colors">
                  Entrar em Contato
                </button>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
