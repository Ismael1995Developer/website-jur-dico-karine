"use client";

import { motion } from "framer-motion";
import { ROTULO_AGENDAR } from "@/config/cta";

export default function CTASection() {
  return (
    <section className="py-24 bg-gradient-to-r from-primary-dark to-primary text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <motion.h2
          className="text-3xl sm:text-4xl md:text-5xl font-bold mb-6 sm:mb-8"
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: "-100px" }}
        >
          Pronto para Defender Seus Direitos?
        </motion.h2>
        <motion.p
          className="text-lg sm:text-xl md:text-2xl text-neutral-light mb-8 sm:mb-12 leading-relaxed"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
          viewport={{ once: true, margin: "-100px" }}
        >
          Agende sua consulta e descubra como podemos ajudá-lo a resolver sua
          questão jurídica de forma eficaz e personalizada.
        </motion.p>
        <motion.div
          className="flex flex-col sm:flex-row gap-4 sm:gap-6 justify-center"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
        >
          <motion.a
            href="/agendamento"
            className="bg-white text-primary-dark px-8 py-4 rounded-lg text-lg font-bold border border-primary/60 hover:text-primary-dark transition-all duration-200"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              duration: 0.5,
              delay: 0.6,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            whileHover={{
              scale: 1.05,
              transition: { duration: 0.2 },
            }}
            whileTap={{ scale: 0.95 }}
            aria-label="Agendar consulta jurídica"
          >
            {ROTULO_AGENDAR}
          </motion.a>
          <motion.a
            href="https://wa.me/5554992143922"
            target="_blank"
            rel="noopener noreferrer"
            className="border-2 border-white text-white px-8 py-4 rounded-lg text-lg font-bold hover:bg-white hover:text-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              duration: 0.5,
              delay: 0.8,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            whileHover={{
              scale: 1.05,
              transition: { duration: 0.2 },
            }}
            whileTap={{ scale: 0.95 }}
            aria-label="Falar com advogada no WhatsApp"
          >
            Falar no WhatsApp
          </motion.a>
        </motion.div>
      </div>
    </section>
  );
}
