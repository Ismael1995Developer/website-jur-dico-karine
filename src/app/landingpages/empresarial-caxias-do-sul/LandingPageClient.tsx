"use client";

import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Check, AlertCircle, Shield, FileText, Users, TrendingUp } from "lucide-react";
import WhatsAppButton from "@/components/ui/WhatsAppButton";

// Lazy load forms for better performance
const LeadCaptureForm = dynamic(
  () => import("@/components/landingpages/LeadCaptureForm"),
  { ssr: true }
);
const ConsultationForm = dynamic(
  () => import("@/components/landingpages/ConsultationForm"),
  { ssr: true }
);
const FAQ = dynamic(() => import("@/components/FAQ"), { ssr: true });

const faqs = [
  {
    question: "Preciso de assessoria jurídica mesmo sendo MEI?",
    answer:
      "Sim! Mesmo sendo MEI, você precisa de orientação jurídica para evitar problemas trabalhistas, contratuais e fiscais. A assessoria preventiva ajuda a proteger seu negócio antes que problemas aconteçam.",
    category: "empresarial",
  },
  {
    question:
      "Qual a diferença entre advogado preventivo e advogado para processo?",
    answer:
      "O advogado preventivo atua ANTES dos problemas acontecerem, orientando sobre contratos, compliance e riscos jurídicos. O advogado para processo atua DEPOIS que o problema já virou ação judicial. A prevenção é sempre mais econômica e eficiente.",
    category: "empresarial",
  },
  {
    question: "A assessoria é mensal?",
    answer:
      "Oferecemos diferentes modalidades de assessoria, incluindo consultoria pontual e acompanhamento mensal. Entre em contato para conhecer o plano ideal para o seu negócio.",
    category: "empresarial",
  },
  {
    question: "Atende apenas Caxias do Sul?",
    answer:
      "Temos foco especial em Caxias do Sul, mas também atendemos empresas de outras cidades da região e de forma remota quando necessário.",
    category: "empresarial",
  },
  {
    question: "Como funciona o atendimento?",
    answer:
      "O atendimento pode ser presencial em Caxias do Sul ou remoto via videoconferência. Iniciamos com uma consulta para entender suas necessidades e depois definimos a melhor estratégia de acompanhamento jurídico.",
    category: "empresarial",
  },
];

export default function LandingPageClient() {
  const scrollToForm = () => {
    const formElement = document.getElementById("lead-capture-form");
    if (formElement) {
      formElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-primary-dark via-primary to-primary-dark text-white py-16 lg:py-24 overflow-hidden">
        <div className="absolute inset-0 bg-black/20" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8 }}
            >
              {/* Selos de Credibilidade */}
              <div className="flex flex-wrap gap-3 mb-6">
                <span className="inline-flex items-center px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-semibold border border-white/30">
                  📍 Atendimento em Caxias do Sul
                </span>
                <span className="inline-flex items-center px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-semibold border border-white/30">
                  ⚖️ Especialista em Direito Empresarial
                </span>
                <span className="inline-flex items-center px-4 py-2 bg-white/20 backdrop-blur-sm rounded-full text-sm font-semibold border border-white/30">
                  ✔ OAB/RS 137.760
                </span>
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold mb-6 leading-tight">
                Assessoria Jurídica Empresarial em{" "}
                <span className="text-secondary">Caxias do Sul</span> para
                Pequenas Empresas
              </h1>

              <p className="text-xl md:text-2xl text-neutral-light mb-8 leading-relaxed">
                Evite processos trabalhistas, multas e prejuízos com orientação
                jurídica preventiva e estratégica para o seu negócio.
              </p>

              <div className="flex flex-col sm:flex-row gap-4">
                <button
                  onClick={scrollToForm}
                  className="bg-primary text-white px-8 py-4 rounded-lg text-lg font-bold hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1 text-center"
                  aria-label="Quero proteger minha empresa agora - Ir para formulário de captura de leads"
                >
                  👉 Quero proteger minha empresa agora
                </button>
                <WhatsAppButton
                  message="Olá! Gostaria de saber mais sobre assessoria jurídica empresarial para minha empresa em Caxias do Sul."
                  className="border-2 border-white text-white px-8 py-4 rounded-lg text-lg font-bold hover:bg-white hover:text-primary-dark transition-all duration-200"
                >
                  📞 Falar direto no WhatsApp
                </WhatsAppButton>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="relative"
            >
              <div className="relative w-full aspect-square max-w-lg mx-auto">
                <Image
                  src="/images/hero.webp"
                  alt="Dra. Karine Paulino - Advogada Empresarial especializada em Direito Empresarial em Caxias do Sul"
                  fill
                  className="object-cover rounded-2xl shadow-2xl"
                  priority
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Bloco de Problema */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Sua empresa está juridicamente protegida?
            </h2>
            <p className="text-lg md:text-xl text-gray-800 max-w-3xl mx-auto font-medium">
              Se você é MEI, autônomo ou dono de pequena empresa em Caxias do
              Sul, provavelmente já enfrentou:
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              "Insegurança em contratos",
              "Dúvidas trabalhistas",
              "Medo de ações judiciais",
              "Falta de orientação preventiva",
              "Risco de multas e fiscalizações",
            ].map((problem, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="flex items-start p-6 bg-red-100 rounded-lg border-2 border-red-200 shadow-sm"
              >
                <AlertCircle className="w-6 h-6 text-primary-dark mr-3 flex-shrink-0 mt-1" />
                <p className="text-gray-900 font-semibold text-base leading-relaxed">{problem}</p>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-12 text-center"
          >
            <p className="text-xl md:text-2xl text-gray-900 font-bold">
              A maioria dos empresários só procura um advogado quando o
              problema já virou processo.
            </p>
            <p className="text-lg md:text-xl text-gray-800 mt-4 font-medium">
              Mas o ideal é <span className="font-bold text-primary-dark">prevenir</span> antes que o prejuízo aconteça.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Bloco de Solução */}
      <section className="py-16 lg:py-20 bg-neutral-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Assessoria Jurídica Preventiva para Empresas
            </h2>
            <p className="text-lg md:text-xl text-gray-700 max-w-3xl mx-auto">
              Com acompanhamento jurídico contínuo, sua empresa passa a:
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {[
              "Reduzir riscos trabalhistas",
              "Evitar litígios desnecessários",
              "Tomar decisões mais seguras",
              "Atuar em conformidade com a legislação",
              "Proteger sua imagem e patrimônio",
            ].map((benefit, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="flex items-center p-4 bg-white rounded-lg shadow-sm"
              >
                <div className="bg-green-100 w-8 h-8 rounded-full flex items-center justify-center mr-4 flex-shrink-0">
                  <Check className="w-5 h-5 text-green-600" />
                </div>
                <p className="text-gray-800 font-medium text-lg">{benefit}</p>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-12 text-center"
          >
            <p className="text-2xl md:text-3xl font-bold text-primary">
              A assessoria jurídica não é custo.
            </p>
            <p className="text-xl md:text-2xl font-bold text-gray-900 mt-2">
              É proteção estratégica.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Serviços */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Serviços Jurídicos Empresariais em Caxias do Sul
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                title: "Elaboração e revisão de contratos",
                icon: FileText,
              },
              {
                title: "Consultoria trabalhista preventiva",
                icon: Shield,
              },
              {
                title: "Defesa em reclamatórias trabalhistas",
                icon: Users,
              },
              {
                title: "Orientação para MEI e microempresas",
                icon: TrendingUp,
              },
              {
                title: "Regularização empresarial",
                icon: FileText,
              },
              {
                title: "Análise de riscos jurídicos",
                icon: Shield,
              },
              {
                title: "Consultoria para autônomos",
                icon: Users,
              },
            ].map((service, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="p-6 bg-white rounded-lg border-2 border-primary/20 hover:border-primary-dark/40 shadow-md hover:shadow-lg transition-all"
              >
                <service.icon className="w-8 h-8 text-primary-dark mb-4" />
                <h3 className="text-lg font-semibold text-gray-900">
                  {service.title}
                </h3>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Diferencial Competitivo */}
      <section className="py-16 lg:py-20 bg-neutral-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Por que escolher Karine Paulino Advocacia?
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              "Atendimento personalizado",
              "Foco em pequenas empresas e MEI",
              "Linguagem clara e objetiva",
              "Estratégia preventiva",
              "Atuação local em Caxias do Sul",
              "Acompanhamento contínuo",
            ].map((diferential, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="p-6 bg-white rounded-lg shadow-sm text-center"
              >
                <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center mx-auto mb-4">
                  <Check className="w-6 h-6 text-white" />
                </div>
                <p className="text-gray-800 font-medium">{diferential}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Bloco de Autoridade */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
                Sobre a Advogada
              </h2>
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-primary mb-2">
                  Karine Paulino
                </h3>
                <p className="text-lg text-gray-700 font-semibold">
                  OAB/RS 137.760
                </p>
              </div>
              <p className="text-lg text-gray-700 leading-relaxed mb-4">
                Atuante em assessoria jurídica empresarial, com atuação focada
                em prevenção de riscos e proteção de empresas em Caxias do Sul
                e região.
              </p>
              <p className="text-lg text-gray-700 leading-relaxed">
                Com experiência em Direito do Trabalho e Empresarial, ofereço
                orientação estratégica para que pequenas empresas e MEI
                cresçam com segurança jurídica, evitando problemas que podem
                comprometer o futuro do negócio.
              </p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
              className="relative"
            >
              <div className="relative w-full aspect-square max-w-md mx-auto">
                <Image
                  src="/images/hero.webp"
                  alt="Dra. Karine Paulino - Advogada especializada em assessoria jurídica empresarial"
                  fill
                  className="object-cover rounded-2xl shadow-xl"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  loading="lazy"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Captura de Leads */}
      <section
        id="lead-capture-form"
        className="py-16 lg:py-20 bg-gradient-to-br from-primary-dark to-primary text-white"
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              📘 Guia Gratuito
            </h2>
            <p className="text-xl md:text-2xl text-neutral-light mb-2">
              7 Erros Jurídicos que Pequenas Empresas Cometem em Caxias do Sul
            </p>
            <p className="text-lg text-neutral-light">
              Receba nosso guia completo e aprenda a proteger sua empresa
            </p>
          </motion.div>
          <LeadCaptureForm />
        </div>
      </section>

      {/* Formulário de Consulta Direta */}
      <section className="py-16 lg:py-20 bg-neutral-cream">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Agende uma conversa e proteja sua empresa
            </h2>
            <p className="text-lg text-gray-700">
              Preencha o formulário abaixo e entraremos em contato em até 24
              horas
            </p>
          </motion.div>
          <ConsultationForm />
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FAQ
            faqs={faqs}
            title="Dúvidas Frequentes - Assessoria Empresarial"
            description="Encontre respostas para as principais dúvidas sobre assessoria jurídica empresarial"
          />
        </div>
      </section>

      {/* CTA Final */}
      <section className="py-16 lg:py-20 bg-gradient-to-r from-primary-dark via-primary to-primary-dark text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6">
              Não espere o problema acontecer.
            </h2>
            <p className="text-xl md:text-2xl text-neutral-light mb-8">
              Empresas que se antecipam juridicamente crescem com mais
              segurança.
            </p>
            <p className="text-lg md:text-xl text-neutral-light mb-10">
              Proteja seu negócio hoje.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <WhatsAppButton
                message="Olá! Gostaria de falar sobre assessoria jurídica empresarial para minha empresa em Caxias do Sul."
                className="bg-white text-primary-dark px-10 py-5 rounded-lg text-xl font-bold hover:bg-neutral-light transition-all duration-200 shadow-xl hover:shadow-2xl transform hover:-translate-y-1"
              >
                👉 Falar com a advogada agora
              </WhatsAppButton>
              <Link
                href="https://calendar.app.google/qaGD7BLZwWuPNpaH9"
                target="_blank"
                rel="noopener noreferrer"
                className="border-2 border-white text-white px-10 py-5 rounded-lg text-xl font-bold hover:bg-white hover:text-primary-dark transition-all duration-200"
              >
                📅 Agendar Consulta
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
