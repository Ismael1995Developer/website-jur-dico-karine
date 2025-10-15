"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import ExperienceDisplay from "./ExperienceDisplay";
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from "@/components/ui/buttons";

export default function Hero() {
  return (
    <section
      className="relative text-white py-12 lg:py-24 overflow-hidden min-h-screen lg:min-h-0 flex items-center"
      style={{ backgroundColor: "#8B0000" }}
      aria-label="Seção principal do site"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center w-full">
          {/* Conteúdo Principal */}
          <motion.div
            className="space-y-6 sm:space-y-8"
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
            {/* Título e Descrição */}
            <motion.div
              className="space-y-5 sm:space-y-6"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            >
              <h1 className="font-bold text-white drop-shadow-lg">
                <span className="block text-2xl sm:text-3xl md:text-4xl mb-1">
                  Defendendo seus
                </span>
                <motion.span
                  className="block text-white my-3 text-4xl sm:text-5xl md:text-6xl drop-shadow-lg"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.6, delay: 0.4, ease: "easeOut" }}
                >
                  Direitos
                </motion.span>
                <span className="block text-2xl sm:text-3xl md:text-4xl mt-1">
                  com Excelência
                </span>
              </h1>

              <motion.p
                className="text-sm sm:text-base md:text-lg text-white/95 leading-relaxed drop-shadow-md max-w-xl text-left"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.6, ease: "easeOut" }}
              >
                Atuação em Direito do Trabalho, Família e Criminal. Atendimento
                personalizado e soluções jurídicas eficazes para você e sua
                família.
              </motion.p>
            </motion.div>

            {/* Estatísticas - 3 cards em linha sempre */}
            <motion.div
              className="grid grid-cols-3 gap-2.5 sm:gap-4 w-full"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.8, ease: "easeOut" }}
            >
              {[
                {
                  component: (
                    <ExperienceDisplay variant="hero" key="experience" />
                  ),
                },
                { label: "Atendimento Personalizado" },
                { label: "Compromisso com Resultados" },
              ].map((stat, index) => (
                <motion.div
                  key={index}
                  className={
                    stat.component
                      ? ""
                      : "text-center bg-black/60 backdrop-blur-sm rounded-lg p-3 sm:p-4 border border-white/20 flex items-center justify-center min-h-[75px] sm:min-h-[85px]"
                  }
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{
                    duration: 0.6,
                    delay: 1 + index * 0.2,
                    ease: "easeOut",
                  }}
                  whileHover={{ scale: 1.05 }}
                >
                  {stat.component ? (
                    stat.component
                  ) : (
                    <div className="text-[10px] leading-[1.3] sm:text-sm font-medium text-white drop-shadow-md px-1">
                      {stat.label}
                    </div>
                  )}
                </motion.div>
              ))}
            </motion.div>

            {/* Botões CTA - 2 botões em linha sempre */}
            <motion.div
              className="flex flex-row gap-3 sm:gap-4 w-full"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 1.4, ease: "easeOut" }}
            >
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex-1"
              >
                <AgendarConsultaButton
                  variant="primary"
                  size="md"
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold shadow-xl hover:shadow-2xl transition-all uppercase tracking-wide"
                />
              </motion.div>
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex-1"
              >
                <NossosServicosButton
                  variant="secondary"
                  size="md"
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold shadow-xl hover:shadow-2xl transition-all uppercase tracking-wide"
                />
              </motion.div>
            </motion.div>
          </motion.div>

          {/* Imagem da Dra. Karine */}
          <motion.div
            className="relative mt-8 lg:mt-0 w-full"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
          >
            <motion.div
              className="relative rounded-2xl overflow-hidden shadow-2xl max-w-sm sm:max-w-md mx-auto lg:max-w-full w-full"
              whileHover={{ scale: 1.02 }}
              transition={{ duration: 0.3 }}
            >
              <Image
                src="/images/foto-karine-home-page.webp"
                alt="Dra. Karine Paulino - Advogada"
                width={400}
                height={500}
                className="w-full h-auto object-cover hero-section"
                priority
                fetchPriority="high"
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 90vw, (max-width: 1024px) 50vw, 400px"
                quality={75}
                placeholder="blur"
                blurDataURL="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAoDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAhEAACAQMDBQAAAAAAAAAAAAABAgMABAUGIWGRkqGx0f/EABUBAQEAAAAAAAAAAAAAAAAAAAMF/8QAGhEAAgIDAAAAAAAAAAAAAAAAAAECEgMRkf/aAAwDAQACEQMRAD8AltJagyeH0AthI5xdrLcNM91BF5pX2HaH9bcfaSXWGaRmknyJckliyjqTzSlT54b6bk+h0R//2Q=="
              />
              {/* Overlay com informações */}
              <motion.div
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 to-transparent p-4 sm:p-5"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 1.2, ease: "easeOut" }}
              >
                <div className="text-white">
                  <h2 className="text-lg sm:text-xl font-bold mb-1 text-white drop-shadow-lg">
                    Dra. Karine Paulino
                  </h2>
                  <p className="text-xs sm:text-sm text-white/95 mb-1 drop-shadow-md">
                    OAB/RS 137.760
                  </p>
                  <p className="text-xs sm:text-sm text-white/95 drop-shadow-md">
                    atuação em Direito do Trabalho
                  </p>
                </div>
              </motion.div>
            </motion.div>

            {/* Badge de avaliação */}
            <motion.div
              className="absolute -top-3 -right-3 sm:-top-4 sm:-right-4 bg-yellow-400 text-gray-900 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-bold shadow-xl"
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 1.6, ease: "easeOut" }}
              whileHover={{ scale: 1.1 }}
            >
              ⭐ 5.0 Avaliação
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
