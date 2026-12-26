"use client";

import { motion } from "framer-motion";
import { AgendarConsultaButton, WhatsAppButton } from "@/components/ui/buttons";

export default function EtapasAtendimento() {
  const etapas = [
    {
      numero: "01",
      titulo: "Contato Inicial",
      descricao:
        "Entre em contato conosco através do formulário, WhatsApp ou telefone. Nossa equipe responderá em até 24 horas.",
      icone: "phone",
      detalhes: [
        "Formulário online disponível 24h",
        "WhatsApp para o primeiro contato",
        "Telefone para consultas diretas",
        "Retorno em horário comercial",
      ],
    },
    {
      numero: "02",
      titulo: "Análise do Caso",
      descricao:
        "Realizamos uma análise detalhada da sua situação jurídica, estudando todos os aspectos do seu caso.",
      icone: "search",
      detalhes: [
        "Análise jurídica do caso",
        "Estudo de precedentes",
        "Avaliação de provas e documentos",
        "Identificação de oportunidades",
      ],
    },
    {
      numero: "03",
      titulo: "Estratégia Personalizada",
      descricao:
        "Desenvolvemos uma estratégia jurídica personalizada para o seu caso, com foco nos melhores resultados.",
      icone: "justice",
      detalhes: [
        "Estratégia personalizada",
        "Plano de ação detalhado",
        "Cronograma de prazos",
        "Expectativas realistas",
      ],
    },
    {
      numero: "04",
      titulo: "Acompanhamento Contínuo",
      descricao:
        "Acompanhamos todo o processo, mantendo você informado sobre cada etapa e evolução do seu caso.",
      icone: "chart",
      detalhes: [
        "Acompanhamento constante",
        "Relatórios periódicos",
        "Comunicação transparente",
        "Suporte completo",
      ],
    },
  ];

  return (
    <section className="py-24 bg-neutral-cream">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          className="text-center mb-16 sm:mb-20"
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.h2
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.2,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            Como Funciona Nosso Atendimento
          </motion.h2>
          <motion.p
            className="text-lg sm:text-xl text-gray-800 max-w-4xl mx-auto leading-relaxed"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: 0.4,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            Processo estruturado e transparente para garantir a melhor
            experiência e os melhores resultados para nossos clientes.
          </motion.p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {etapas.map((etapa, index) => (
            <div key={index} className="relative flex flex-col">
              {/* Linha conectora */}
              {index < etapas.length - 1 && (
                <motion.div
                  className="hidden lg:block absolute top-16 left-full w-full h-0.5 bg-primary/20 transform translate-x-4 z-0"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  transition={{
                    duration: 0.8,
                    delay: 1.2 + index * 0.2,
                    ease: [0.25, 0.1, 0.25, 1],
                  }}
                  viewport={{ once: true, margin: "-100px" }}
                />
              )}

              <div className="relative bg-white rounded-2xl p-6 lg:p-8 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2 z-10 flex flex-col h-full min-h-[520px]">
                {/* Número da etapa */}
                <motion.div
                  className="absolute -top-4 left-1/2 transform -translate-x-1/2"
                  initial={{ scale: 0, rotate: -180 }}
                  whileInView={{ scale: 1, rotate: 0 }}
                  transition={{
                    duration: 0.6,
                    delay: 1 + index * 0.2,
                    ease: [0.25, 0.1, 0.25, 1],
                  }}
                  viewport={{ once: true, margin: "-100px" }}
                >
                  <div className="w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center font-bold text-lg">
                    {etapa.numero}
                  </div>
                </motion.div>

                {/* Ícone */}
                <div className="text-center mb-6 mt-6 flex flex-col flex-1">
                  <motion.div
                    className="flex justify-center mb-4 flex-shrink-0"
                    initial={{ scale: 0, rotate: -90 }}
                    whileInView={{ scale: 1, rotate: 0 }}
                    transition={{
                      duration: 0.6,
                      delay: 1.2 + index * 0.2,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: "-100px" }}
                  >
                    {etapa.icone === "phone" && (
                      <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                        <svg
                          className="w-6 h-6"
                          fill="white"
                          viewBox="0 0 24 24"
                        >
                          <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
                        </svg>
                      </div>
                    )}
                    {etapa.icone === "search" && (
                      <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                        <svg
                          className="w-6 h-6"
                          fill="white"
                          viewBox="0 0 24 24"
                        >
                          <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
                        </svg>
                      </div>
                    )}
                    {etapa.icone === "justice" && (
                      <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                        <svg
                          className="w-6 h-6"
                          fill="white"
                          viewBox="0 0 24 24"
                        >
                          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                        </svg>
                      </div>
                    )}
                    {etapa.icone === "chart" && (
                      <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                        <svg
                          className="w-6 h-6"
                          fill="white"
                          viewBox="0 0 24 24"
                        >
                          <path d="M3 13h2v8H3v-8zm4-6h2v14H7V7zm4-6h2v20h-2V1zm4 4h2v16h-2V5zm4 2h2v14h-2V7z" />
                        </svg>
                      </div>
                    )}
                  </motion.div>
                  <motion.h3
                    className="text-lg lg:text-xl font-bold text-primary-dark mb-3 flex-shrink-0 min-h-[3.5rem] flex items-center justify-center text-center"
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: 1.4 + index * 0.2,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: "-100px" }}
                  >
                    {etapa.titulo}
                  </motion.h3>
                  <motion.p
                    className="text-gray-800 leading-relaxed mb-4 text-sm lg:text-base flex-shrink-0 min-h-[5rem]"
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: 1.6 + index * 0.2,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: "-100px" }}
                  >
                    {etapa.descricao}
                  </motion.p>

                  {/* Detalhes */}
                  <motion.ul
                    className="space-y-2 flex-1 flex flex-col justify-start"
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    transition={{
                      duration: 0.5,
                      delay: 1.8 + index * 0.2,
                      ease: [0.25, 0.1, 0.25, 1],
                    }}
                    viewport={{ once: true, margin: "-100px" }}
                  >
                    {etapa.detalhes.map((detalhe, idx) => (
                      <motion.li
                        key={idx}
                        className="flex items-start text-xs lg:text-sm text-gray-800"
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.3,
                          delay: 2 + index * 0.2 + idx * 0.1,
                          ease: [0.25, 0.1, 0.25, 1],
                        }}
                        viewport={{ once: true, margin: "-100px" }}
                      >
                        <svg
                          className="w-3 h-3 lg:w-4 lg:h-4 text-secondary mr-2 mt-0.5 flex-shrink-0"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                        {detalhe}
                      </motion.li>
                    ))}
                  </motion.ul>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <motion.div
          className="text-center mt-16"
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 2.5, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            className="bg-white rounded-2xl p-8 shadow-lg max-w-2xl mx-auto"
            initial={{ scale: 0.9 }}
            whileInView={{ scale: 1 }}
            transition={{
              duration: 0.6,
              delay: 2.7,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <motion.h3
              className="text-2xl font-bold text-primary-dark mb-4"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.5,
                delay: 2.9,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              Pronto para Começar?
            </motion.h3>
            <motion.p
              className="text-gray-800 mb-6"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.5,
                delay: 3.1,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              Entre em contato conosco e dê o primeiro passo para resolver sua
              questão jurídica.
            </motion.p>
            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.5,
                delay: 3.3,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <AgendarConsultaButton
                  variant="primary"
                  trackingContext="etapas-atendimento"
                  trackingPosition="bottom"
                />
              </motion.div>
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <WhatsAppButton variant="secondary" />
              </motion.div>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
