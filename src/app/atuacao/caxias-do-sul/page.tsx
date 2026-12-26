import type { Metadata } from "next";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  CheckCircle,
  ChevronRight,
} from "lucide-react";
import Image from "next/image";
import { AgendarConsultaButton } from "@/components/ui/buttons";
import LocalBusinessSchema from "@/components/structured-data/LocalBusinessSchema";
import WebPageSchema from "@/components/structured-data/WebPageSchema";
import { diferenciais } from "@/data/cidades";
import {
  FOTO_KARINE,
  OAB,
  OFFICE_ADDRESS_TEXT,
  SOCIAL_IMAGE,
} from "@/data/escritorio";
import { faqsCidades, getFAQSchema } from "@/data/faqs-cidades";

import { env } from "@/config/env";
import ArtigosRecentes from "@/components/sections/ArtigosRecentes";
import { CATEGORIAS_POR_AREA } from "@/lib/blog";

const TITLE = "Advocacia Trabalhista em Caxias do Sul/RS | Dra. Karine Paulino";
const DESCRIPTION =
  "Direito do Trabalho em Caxias do Sul: rescisão, verbas rescisórias, horas extras e acidente de trabalho. Atendimento presencial e online. OAB/RS 137.760.";
const URL = `${env.SITE_URL}/atuacao/caxias-do-sul`;
const SOCIAL = `${env.SITE_URL}${SOCIAL_IMAGE.path}`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "advogado trabalhista caxias do sul",
    "advogada trabalhista caxias do sul",
    "advogados trabalhistas caxias do sul",
    "advogado direito do trabalho caxias do sul",
    "advogada direito trabalhista caxias do sul",
    "escritório advocacia trabalhista caxias do sul",
    "advogado rescisão trabalhista caxias do sul",
    "advogado verbas rescisórias caxias do sul",
    "advogado trabalhista serra gaúcha",
    "advogado acidente de trabalho caxias do sul",
    "advogado horas extras caxias do sul",
    "advogado assédio moral caxias do sul",
    "advogado fgts caxias do sul",
  ],
  alternates: {
    canonical: URL,
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: URL,
    siteName: "Dra. Karine Paulino Advogada",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: SOCIAL,
        width: SOCIAL_IMAGE.width,
        height: SOCIAL_IMAGE.height,
        type: SOCIAL_IMAGE.type,
        alt: "Dra. Karine Paulino, advogada trabalhista em Caxias do Sul/RS",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [SOCIAL],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function CaxiasDoSulPage() {
  const servicos = [
    "Rescisões Contratuais e Verbas Rescisórias",
    "Ações Trabalhistas contra Empresas",
    "Horas Extras e Adicional Noturno",
    "Acidente de Trabalho e Doença Ocupacional",
    "Assédio Moral e Sexual no Trabalho",
    "FGTS, Seguro Desemprego e Benefícios",
    "Consultoria Preventiva para Empresas",
    "Negociação e Acordo Trabalhista",
  ];

  const faqs = faqsCidades["caxias-do-sul"];
  const faqSchema = getFAQSchema("caxias-do-sul");

  return (
    <>
      {/* Schema Markup */}
      <LocalBusinessSchema cidade="Caxias do Sul" cidadeSlug="caxias-do-sul" />
      <WebPageSchema url={URL} name={TITLE} description={DESCRIPTION} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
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
                name: "Caxias do Sul",
                item: "https://karinepaulinoadvocacia.com.br/atuacao/caxias-do-sul",
              },
            ],
          }),
        }}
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
              <span className="text-gray-900 font-medium">Caxias do Sul</span>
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
                  Caxias do Sul - RS
                </div>
                <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                  Advogada Trabalhista em Caxias do Sul
                </h1>
                <p className="text-xl text-white/90 mb-8 leading-relaxed">
                  Atuação em Direito do Trabalho em Caxias do Sul e na Serra
                  Gaúcha, com escritório no Centro da cidade. Atendimento
                  presencial e online, com orientação jurídica clara em cada
                  etapa.
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <AgendarConsultaButton
                    variant="secondary"
                    size="lg"
                    className="bg-white text-primary hover:bg-gray-100"
                    trackingContext="city-page-hero"
                    trackingLabel="Caxias do Sul"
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
                    alt="Dra. Karine Paulino, advogada atuante em Direito do Trabalho em Caxias do Sul/RS"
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
              Como funciona o atendimento em Caxias do Sul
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
                Serviços de Direito Trabalhista em Caxias do Sul
              </h2>
              <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                Atendimento completo em questões trabalhistas para trabalhadores
                e empresas de Caxias do Sul e região da Serra Gaúcha
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
              {servicos.map((servico, index) => (
                <div
                  key={index}
                  className="bg-white rounded-lg p-6 border-2 border-gray-200 hover:border-primary hover:shadow-lg transition-all duration-300"
                >
                  <div className="flex items-start">
                    <CheckCircle className="w-6 h-6 text-primary mr-3 flex-shrink-0 mt-1" />
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {servico}
                      </h3>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-center">
              <Link href="/servicos/trabalho">
                <button className="px-8 py-4 bg-primary text-white rounded-lg font-semibold hover:bg-primary-dark transition-colors shadow-lg">
                  Ver Todos os Serviços Trabalhistas
                </button>
              </Link>
            </div>
          </div>
        </section>

        {/* FAQs Section */}
        <section className="py-16 bg-white">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-8 text-center">
              Perguntas Frequentes - Advogado Trabalhista Caxias do Sul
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
                  <p className="text-gray-700 leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Sobre Caxias do Sul */}
        <section className="py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              <div>
                <h2 className="text-3xl font-bold text-gray-900 mb-6">
                  Advogado Trabalhista em Caxias do Sul
                </h2>
                <div className="prose prose-lg text-gray-700 space-y-4">
                  <p>
                    <strong>Caxias do Sul</strong> é um dos principais polos
                    industriais e comerciais do Rio Grande do Sul, com forte
                    presença de metalúrgicas, empresas automotivas e comércio
                    diversificado.
                  </p>
                  <p>
                    Com um mercado de trabalho dinâmico e diversificado,
                    questões trabalhistas são comuns, desde rescisões
                    contratuais até casos mais complexos de direitos
                    trabalhistas não reconhecidos.
                  </p>
                  <p>
                    Nossa atuação em <strong>Caxias do Sul</strong> abrange todo
                    o Direito do Trabalho, oferecendo suporte jurídico para
                    trabalhadores e empresas da região. Com escritório local e
                    atendimento online, facilitamos o acesso à justiça
                    trabalhista.
                  </p>
                  <p>
                    <strong>Principais setores atendidos:</strong> Metalúrgica,
                    Automotivo, Comércio, Serviços, Construção Civil, Indústria
                    de Transportes e Logística.
                  </p>
                </div>
              </div>

              <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-8 border border-gray-200">
                <h3 className="text-2xl font-bold text-gray-900 mb-6">
                  Informações de Contato
                </h3>
                <div className="space-y-6">
                  <div className="flex items-start">
                    <MapPin className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">Escritório</p>
                      <p className="text-gray-600">{OFFICE_ADDRESS_TEXT}</p>
                      <p className="text-sm text-gray-500 mt-1">
                        Atendimento presencial e online
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <Phone className="w-6 h-6 text-primary mr-4 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-gray-900">
                        Telefone / WhatsApp
                      </p>
                      <a
                        href="https://wa.me/5554992143922"
                        className="text-primary hover:text-primary-dark font-medium"
                      >
                        (54) 99214-3922
                      </a>
                      <p className="text-sm text-gray-500 mt-1">
                        Atendimento rápido via WhatsApp
                      </p>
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
                      <p className="font-semibold text-gray-900">
                        Horário de Atendimento
                      </p>
                      <p className="text-gray-600">Segunda a Sexta</p>
                      <p className="text-gray-600">09:00 às 18:00</p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-gray-200">
                  <p className="text-sm text-gray-600">
                    <strong className="text-gray-900">OAB/RS 137.760</strong> -
                    Registro ativo na Ordem dos Advogados do Brasil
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
              Precisa de um Advogado Trabalhista em Caxias do Sul?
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
                trackingLabel="Caxias do Sul"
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
