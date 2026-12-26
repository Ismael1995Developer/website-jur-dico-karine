"use client";

import { type ReactElement } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import ExperienceDisplay from "./ExperienceDisplay";
import { Star } from "lucide-react";
import { AVALIACOES_GOOGLE, formatarNota } from "@/data/avaliacoes-google";
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from "@/components/ui/buttons";
import { useUserLocation } from "@/hooks/useUserLocation";
import { cidadesData } from "@/data/cidades";

export default function Hero() {
  const location = useUserLocation();

  // POLÍTICA DE ATENDIMENTO:
  // - Apenas Brasil: atendimento presencial (RS) ou remoto (outros estados)
  // - Outros países: apenas atendimento remoto/online
  const isBrasil =
    location.country === "BR" ||
    location.country === "Brasil" ||
    location.country === "Brazil";
  const isRioGrandeDoSul =
    location.state === "RS" || location.region === "Rio Grande do Sul";
  const isOutroEstadoBrasil = isBrasil && !isRioGrandeDoSul;
  const isOutroPais = !isBrasil;

  // Verificar se atendemos a cidade do usuário (apenas se for Brasil e RS)
  const cidadeSlug =
    isBrasil && isRioGrandeDoSul
      ? Object.keys(cidadesData).find((slug) => {
          const cidade = cidadesData[slug as keyof typeof cidadesData];
          return (
            cidade.nome.toLowerCase() === location.city.toLowerCase() ||
            cidade.nomeCompleto
              .toLowerCase()
              .includes(location.city.toLowerCase())
          );
        })
      : null;

  const cidadeAtendida = cidadeSlug
    ? cidadesData[cidadeSlug as keyof typeof cidadesData]
    : null;

  // H1 fixo e informativo (Provimento 205/2021 da OAB: sem promessa de
  // resultado). Também é idêntico no SSR e no cliente, o que mantém o
  // elemento LCP estável (sem troca de texto após a hidratação).
  const title = {
    line1: "Atuação em",
    line2: "Direito do Trabalho",
    line3: "e Demais Áreas no Rio Grande do Sul",
  };

  const areas = "Direito do Trabalho, Família, Previdenciário, Cível e Penal";

  // Descrição informativa conforme a modalidade de atendimento possível para
  // o visitante: presencial só no escritório em Caxias do Sul.
  const getDynamicDescription = () => {
    if (cidadeAtendida) {
      return `Atendimento online para ${cidadeAtendida.nome} e presencial no escritório em Caxias do Sul. Atuação em ${areas}, com orientação jurídica clara em cada etapa.`;
    }

    if (isRioGrandeDoSul) {
      return `Escritório em Caxias do Sul com atendimento presencial e online para todo o Rio Grande do Sul. Atuação em ${areas}, com orientação jurídica clara em cada etapa.`;
    }

    if (isOutroEstadoBrasil) {
      return `Atendimento online para todo o Brasil, por videoconferência, e presencial no escritório em Caxias do Sul/RS. Atuação em ${areas}.`;
    }

    if (isOutroPais) {
      return `Atendimento online por videoconferência para brasileiros no exterior. Escritório em Caxias do Sul/RS com atuação em ${areas}.`;
    }

    return `Escritório em Caxias do Sul/RS com atendimento presencial e online. Atuação em ${areas}, com orientação jurídica clara em cada etapa.`;
  };

  const getDynamicStats = () => {
    const stats: Array<{ component?: ReactElement; label?: string }> = [
      {
        component: <ExperienceDisplay variant="hero" key="experience" />,
      },
      { label: "Atendimento Dedicado" },
      { label: "Orientação Jurídica Clara" },
    ];

    return stats;
  };

  const dynamicStats = getDynamicStats();

  return (
    <section
      className="relative text-white py-12 lg:py-24 overflow-hidden min-h-screen lg:min-h-0 flex items-center"
      style={{ backgroundColor: "#8B0000" }}
      aria-label="Seção principal do site"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center w-full">
          {/* Conteúdo Principal */}
          <div className="space-y-6 sm:space-y-8">
            {/* Título e Descrição */}
            <div className="space-y-5 sm:space-y-6">
              {cidadeAtendida && (
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6 }}
                  className="inline-block bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-semibold text-white border border-white/30"
                >
                  📍 Atendimento online para {cidadeAtendida.nome}
                </motion.div>
              )}

              <h1 className="font-bold text-white drop-shadow-lg">
                <span className="block text-2xl sm:text-3xl md:text-4xl mb-1">
                  {title.line1}
                </span>
                <span className="block text-white my-3 text-4xl sm:text-5xl md:text-6xl drop-shadow-lg font-extrabold">
                  {title.line2}
                </span>
                <span className="block text-2xl sm:text-3xl md:text-4xl mt-1 font-semibold">
                  {title.line3}
                </span>
              </h1>

              <p className="text-sm sm:text-base md:text-lg text-white/95 leading-relaxed drop-shadow-md max-w-xl text-left">
                {getDynamicDescription()}
              </p>
            </div>

            {/* Estatísticas - 3 cards em linha sempre */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 w-full">
              {dynamicStats.map((stat, index) => (
                <motion.div
                  key={index}
                  className={
                    stat.component
                      ? ""
                      : "text-center bg-black/60 backdrop-blur-sm rounded-lg p-3 sm:p-4 border border-white/20 flex items-center justify-center min-h-[75px] sm:min-h-[85px]"
                  }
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
            </div>

            {/* Botões CTA - 2 botões em linha sempre */}
            <div className="flex flex-row gap-3 sm:gap-4 w-full">
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex-1"
              >
                <AgendarConsultaButton
                  variant="primary"
                  size="md"
                  trackingContext="hero"
                  trackingPosition="top"
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold transition-all uppercase tracking-wide bg-white text-primary-dark hover:bg-white hover:text-primary-dark border border-primary/60"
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
                  className="w-full text-[12px] sm:text-base py-3.5 sm:py-4 font-bold transition-all uppercase tracking-wide bg-white text-primary-dark hover:bg-white hover:text-primary-dark border border-primary/60"
                />
              </motion.div>
            </div>

            {/* Nota pública no Google (mesma fonte de /quem-somos) */}
            <a
              href={AVALIACOES_GOOGLE.perfilUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-track-location="hero_google_rating"
              className="mt-4 inline-flex items-center gap-1.5 text-sm text-white/90 hover:text-white hover:underline"
            >
              <Star
                className="h-4 w-4 fill-yellow-400 text-yellow-400"
                aria-hidden="true"
              />
              {formatarNota(AVALIACOES_GOOGLE.nota)} no Google ·{" "}
              {AVALIACOES_GOOGLE.total} avaliações públicas
              <span className="sr-only">(abre em nova aba)</span>
            </a>
          </div>

          {/* Imagem da Dra. Karine */}
          <div className="relative mt-8 lg:mt-0 w-full">
            <motion.div
              className="relative rounded-2xl overflow-hidden shadow-2xl max-w-sm sm:max-w-md mx-auto lg:max-w-full w-full"
              whileHover={{ scale: 1.02 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              style={{ willChange: "transform" }}
            >
              <Image
                src="/images/foto-karine-home-page.jpeg"
                alt="Dra. Karine Paulino, advogada em Caxias do Sul/RS, OAB/RS 137.760"
                width={400}
                height={500}
                className="w-full h-auto object-cover hero-section"
                priority
                fetchPriority="high"
                decoding="async"
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 90vw, (max-width: 1024px) 50vw, 400px"
                quality={75}
              />
              {/* Overlay com informações */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 to-transparent p-4 sm:p-5">
                <div className="text-white">
                  <h2 className="text-lg sm:text-xl font-bold mb-1 text-white drop-shadow-lg">
                    Dra. Karine Paulino
                  </h2>
                  <p className="text-xs sm:text-sm text-white/95 mb-1 drop-shadow-md">
                    OAB/RS 137.760
                  </p>
                  <p className="text-xs sm:text-sm text-white/95 drop-shadow-md">
                    {cidadeAtendida
                      ? `Atendimento online para ${cidadeAtendida.nome}`
                      : isRioGrandeDoSul
                        ? "Atuação no Rio Grande do Sul"
                        : isOutroEstadoBrasil
                          ? "Atendimento Online para Todo Brasil"
                          : "Atuação em Direito do Trabalho"}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
