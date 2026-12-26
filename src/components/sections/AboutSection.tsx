"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Play } from "lucide-react";
import ExperienceDisplay from "../ExperienceDisplay";
import { ROTULO_AGENDAR } from "@/config/cta";
import { FORMACAO_POS_TEXTO } from "@/data/escritorio";

export default function AboutSection() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fullscreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (videoError) return;

    const videoElement = videoRef.current;
    if (!videoElement) return;

    const dataSrc = videoElement.dataset.src;
    if (!dataSrc) return;

    const loadVideo = () => {
      if (!videoElement.src) {
        videoElement.src = dataSrc;
        videoElement.load();
      }
    };

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              loadVideo();
              observer.disconnect();
            }
          });
        },
        { rootMargin: "200px" },
      );

      observer.observe(videoElement);

      return () => {
        observer.disconnect();
      };
    }

    loadVideo();
  }, [videoError]);

  // Carregar vídeo no popup quando abrir
  useEffect(() => {
    if (isFullscreen && fullscreenVideoRef.current) {
      const fullscreenVideo = fullscreenVideoRef.current;
      const dataSrc = fullscreenVideo.dataset.src;
      if (dataSrc && !fullscreenVideo.src) {
        fullscreenVideo.src = dataSrc;
        fullscreenVideo.load();
      }
    }
  }, [isFullscreen]);

  // Prevenir scroll do body quando popup estiver aberto
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isFullscreen]);

  const handleVideoClick = () => {
    setIsFullscreen(true);
  };

  const handleCloseFullscreen = () => {
    setIsFullscreen(false);
    if (fullscreenVideoRef.current) {
      fullscreenVideoRef.current.pause();
    }
  };

  return (
    <>
      <section className="py-24 bg-neutral-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Coluna Esquerda - Texto */}
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <motion.h2
                className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6 sm:mb-8"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.2,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                Sobre a Dra. Karine Paulino
              </motion.h2>
              <motion.p
                className="text-lg sm:text-xl text-gray-800 mb-6 sm:mb-8 leading-relaxed"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.4,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                Com mais de{" "}
                <ExperienceDisplay
                  variant="inline"
                  key="experience"
                  showLabel={false}
                />{" "}
                anos de experiência na advocacia, a sócia Dra. Karine Paulino é
                atuante na área de Direito do Trabalho e formada pela Faculdade
                da Serra Gaúcha (FSG).
              </motion.p>
              <motion.p
                className="text-lg sm:text-xl text-gray-800 mb-6 sm:mb-8 leading-relaxed"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.5,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                {FORMACAO_POS_TEXTO}, base técnica para a atuação em questões
                trabalhistas, de acidentes e de saúde no trabalho. Possui
                vivência na condução de reclamações trabalhistas, elaboração de
                defesas e acordos extrajudiciais, além de atuar na assessoria
                preventiva a empresas e trabalhadores.
              </motion.p>
              <motion.p
                className="text-lg sm:text-xl text-gray-800 mb-8 sm:mb-10 leading-relaxed"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.6,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                O escritório também atua em Direito Cível, Previdenciário e de
                Família, com uma atuação integrada em diversas áreas. Nossa
                missão é assegurar que seus direitos sejam respeitados,
                oferecendo atendimento personalizado e acompanhamento completo
                do seu caso.
              </motion.p>
              <motion.div
                className="flex flex-col sm:flex-row gap-4 sm:gap-6"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.8,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
              >
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <a
                    href="/quem-somos"
                    className="bg-primary text-white px-6 sm:px-8 py-4 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center text-base sm:text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 min-h-[48px] flex items-center justify-center"
                    aria-label="Conhecer a história da Dra. Karine Paulino"
                  >
                    Conheça Nossa História
                  </a>
                </motion.div>
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <a
                    href="/agendamento"
                    className="bg-primary text-white px-6 sm:px-8 py-4 rounded-lg font-bold hover:bg-primary-dark transition-all duration-200 text-center text-base sm:text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 min-h-[48px] flex items-center justify-center"
                    aria-label="Agendar consulta jurídica"
                  >
                    {ROTULO_AGENDAR}
                  </a>
                </motion.div>
              </motion.div>
            </motion.div>

            {/* Coluna Direita - Vídeo */}
            <motion.div
              className="relative mt-12 lg:mt-0"
              initial={{ opacity: 0, x: 50 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.8,
                delay: 0.4,
                ease: [0.25, 0.1, 0.25, 1],
              }}
              viewport={{ once: true, margin: "-100px" }}
            >
              <motion.div
                className="relative cursor-pointer group"
                initial={{ scale: 0.8, rotate: -5 }}
                whileInView={{ scale: 1, rotate: 0 }}
                transition={{
                  duration: 0.8,
                  delay: 0.6,
                  ease: [0.25, 0.1, 0.25, 1],
                }}
                viewport={{ once: true, margin: "-100px" }}
                onClick={handleVideoClick}
                whileHover={{ scale: 1.02 }}
              >
                {videoError ? (
                  <div className="relative">
                    <Image
                      src="/images/hero.webp"
                      alt="Dra. Karine Paulino"
                      width={1280}
                      height={720}
                      className="w-full h-auto rounded-2xl shadow-2xl object-cover"
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 rounded-2xl text-center p-6 text-white">
                      <p className="text-lg font-semibold">
                        Não foi possível carregar o vídeo no momento.
                      </p>
                      <p className="text-sm text-gray-200 mt-2">
                        Entre em contato conosco para receber a apresentação
                        completa.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-black w-full">
                    {/* Vídeo inline */}
                    <div
                      className="relative w-full aspect-video"
                      style={{ minHeight: "300px" }}
                    >
                      <video
                        ref={videoRef}
                        data-src="/videos/Advogada karine paulino.mp4"
                        muted
                        loop
                        autoPlay
                        playsInline
                        preload="none"
                        className="w-full h-full object-cover"
                        poster="/images/hero.webp"
                        aria-label="Vídeo da Dra. Karine Paulino - apresentação"
                        onError={() => setVideoError(true)}
                        suppressHydrationWarning
                      />
                      {/* Overlay escuro com pointer-events-none para permitir cliques */}
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors pointer-events-none" />

                      {/* Botão de Play centralizado (sempre visível) */}
                      <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                        <motion.div
                          className="bg-primary/90 hover:bg-primary text-white rounded-full p-6 sm:p-8 shadow-2xl pointer-events-auto cursor-pointer"
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          <Play className="w-12 h-12 sm:w-16 sm:h-16 fill-white ml-1" />
                        </motion.div>
                      </div>

                      {/* Texto overlay no canto inferior direito */}
                      <div className="absolute bottom-4 right-4 bg-primary/90 text-white px-4 py-2 rounded-lg text-sm font-semibold z-10 pointer-events-none">
                        <ExperienceDisplay variant="about-home" />
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Popup Fullscreen do Vídeo */}
      <AnimatePresence>
        {isFullscreen && (
          <>
            {/* Overlay escuro no fundo */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="fixed inset-0 bg-black/90 z-[9998] backdrop-blur-sm"
              onClick={handleCloseFullscreen}
            />

            {/* Container do vídeo fullscreen */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-8"
              onClick={(e) => {
                // Fechar ao clicar fora do vídeo
                if (e.target === e.currentTarget) {
                  handleCloseFullscreen();
                }
              }}
            >
              <div
                className="relative bg-black rounded-lg overflow-hidden shadow-2xl flex items-center justify-center"
                style={{
                  width: "min(90vw, 1200px)",
                  height: "min(90vh, calc(90vw * 9 / 16))",
                  maxHeight: "min(90vh, 675px)",
                }}
              >
                {/* Botão de fechar */}
                <button
                  onClick={handleCloseFullscreen}
                  className="absolute top-4 right-4 z-10 bg-black/70 hover:bg-black/90 text-white rounded-full p-2 sm:p-3 transition-colors"
                  aria-label="Fechar vídeo"
                >
                  <X className="w-6 h-6 sm:w-8 sm:h-8" />
                </button>

                {/* Vídeo fullscreen */}
                {!videoError ? (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <video
                      ref={fullscreenVideoRef}
                      data-src="/videos/Advogada karine paulino.mp4"
                      controls
                      autoPlay
                      className="w-full h-full object-contain"
                      poster="/images/hero.webp"
                      aria-label="Vídeo da Dra. Karine Paulino explicando sobre atendimento jurídico"
                      title="Dra. Karine Paulino - Atendimento Jurídico"
                      onError={() => setVideoError(true)}
                    >
                      Seu navegador não suporta o elemento de vídeo.
                    </video>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black text-center p-6 text-white">
                    <p className="text-lg font-semibold">
                      Não foi possível carregar o vídeo no momento.
                    </p>
                    <p className="text-sm text-gray-200 mt-2">
                      Entre em contato conosco para receber a apresentação
                      completa.
                    </p>
                    <button
                      onClick={handleCloseFullscreen}
                      className="mt-4 bg-primary hover:bg-primary-dark text-white px-6 py-3 rounded-lg font-semibold transition-colors"
                    >
                      Fechar
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
