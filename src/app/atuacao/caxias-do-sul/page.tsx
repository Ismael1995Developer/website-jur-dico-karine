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
import { AgendarConsultaButton } from "@/components/ui/buttons";
import LocalBusinessSchema from "@/components/structured-data/LocalBusinessSchema";
import { faqsCidades, getFAQSchema } from "@/data/faqs-cidades";

export const metadata: Metadata = {
  title:
    "Advogado Trabalhista Caxias do Sul - em Direito do Trabalho | Dra. Karine Paulino OAB/RS 137.760",
  description:
    "⚖️ Advogada Trabalhista em Caxias do Sul ✓ atuante em Rescisões, Verbas Rescisórias e Ações Trabalhistas ✓ OAB/RS 137.760 ✓ Atendimento Presencial e Online ✓ Consulta agendada",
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
    "melhor advogado trabalhista caxias do sul",
    "advogado trabalhista caxias do sul preço",
    "advogado trabalhista caxias do sul grátis",
    "OAB caxias do sul trabalhista",
  ],
  alternates: {
    canonical: "https://karinepaulinoadvocacia.com.br/atuacao/caxias-do-sul",
  },
  openGraph: {
    title:
      "Advogado Trabalhista Caxias do Sul | Dra. Karine Paulino OAB/RS 137.760",
    description:
      "Advogada atuante em Direito do Trabalho em Caxias do Sul. Rescisões, verbas rescisórias, ações trabalhistas. Atendimento presencial e online. Consulta agendada.",
    url: "https://karinepaulinoadvocacia.com.br/atuacao/caxias-do-sul",
    siteName: "Dra. Karine Paulino Advogada",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
        width: 1200,
        height: 630,
        alt: "Advogada Trabalhista em Caxias do Sul - Dra. Karine Paulino",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Advogado Trabalhista Caxias do Sul | Dra. Karine Paulino",
    description:
      "Especialista em Direito do Trabalho em Caxias do Sul. OAB/RS 137.760",
    images: [
      "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.webp",
    ],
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
                  Atuante em Direito do Trabalho em Caxias do Sul e região.
                  Defendendo seus direclsitos trabalhistas com ética, dedicação
                  e experiência comprovada na Serra Gaúcha.
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <AgendarConsultaButton
                    variant="secondary"
                    size="lg"
                    className="bg-white text-primary hover:bg-gray-100"
                  />
                  <Link href="/servicos/trabalho">
                    <button className="w-full sm:w-auto px-8 py-4 border-2 border-white text-white rounded-lg font-semibold hover:bg-white/10 transition-colors">
                      Ver Serviços
                    </button>
                  </Link>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-sm rounded-3xl p-8 border border-white/20">
                <h2 className="text-2xl font-bold mb-6 text-white">
                  Por que escolher?
                </h2>
                <ul className="space-y-4">
                  {[
                    "Experiência Comprovada em Direito Trabalhista",
                    "Atendimento Presencial em Caxias do Sul",
                    "Consultoria Online para sua Comodidade",
                    "OAB/RS 137.760 - Registro Ativo",
                    "Atuação Ética conforme Código OAB",
                    "Especialização em Ações Trabalhistas",
                  ].map((item, index) => (
                    <li key={index} className="flex items-start">
                      <CheckCircle className="w-5 h-5 text-white mr-3 flex-shrink-0 mt-0.5" />
                      <span className="text-white/90">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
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
                    o Direito do Trabalho, oferecendo suporte jurídico
                    especializado para trabalhadores e empresas da região. Com
                    escritório local e atendimento online, facilitamos o acesso
                    à justiça trabalhista.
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
                      <p className="font-semibold text-gray-900">Localização</p>
                      <p className="text-gray-600">Caxias do Sul - RS</p>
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
                        href="https://wa.me/555492143922"
                        className="text-primary hover:text-primary-dark font-medium"
                      >
                        (54) 9214-3922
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

        {/* CTA Section */}
        <section className="py-16 bg-gradient-to-r from-primary to-primary-dark text-white">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Precisa de um Advogado Trabalhista em Caxias do Sul?
            </h2>
            <p className="text-xl text-white/90 mb-8">
              Agende uma consulta gratuita e proteja seus direitos trabalhistas
              com atendimento especializado
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <AgendarConsultaButton
                variant="secondary"
                size="lg"
                className="bg-white text-primary hover:bg-gray-100"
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
