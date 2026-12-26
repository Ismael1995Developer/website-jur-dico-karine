"use client";

import { useState } from "react";

interface FAQItem {
  question: string;
  answer: string;
  category?: string;
}

interface FAQProps {
  faqs: FAQItem[];
  title?: string;
  description?: string;
}

export default function FAQ({
  faqs,
  title = "Perguntas Frequentes",
  description = "Encontre respostas para as dúvidas mais comuns sobre nossos serviços jurídicos.",
}: FAQProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  // Dividir FAQs em duas colunas
  const midpoint = Math.ceil(faqs.length / 2);
  const leftColumnFAQs = faqs.slice(0, midpoint);
  const rightColumnFAQs = faqs.slice(midpoint);

  return (
    <section className="py-24" style={{ backgroundColor: "#f6f2ec" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-16 sm:mb-20">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary rounded-full mb-6">
            <svg
              className="w-8 h-8 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="text-4xl sm:text-5xl md:text-6xl font-bold text-primary-dark mb-6">
            {title}
          </h2>
          <p className="text-xl sm:text-2xl text-gray-600 max-w-4xl mx-auto leading-relaxed font-light">
            {description}
          </p>
        </div>

        {/* FAQ Items - 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Left Column */}
          <div className="space-y-6">
            {leftColumnFAQs.map((faq, index) => (
              <div
                key={index}
                className="bg-white rounded-3xl shadow-lg hover:shadow-2xl overflow-hidden transition-all duration-500 border border-gray-100"
              >
                <button
                  onClick={() => toggleFAQ(index)}
                  className="w-full px-8 py-6 text-left flex justify-between items-start hover:bg-gray-50 transition-colors duration-300 group"
                  aria-expanded={openIndex === index}
                  aria-controls={`faq-answer-${index}`}
                  aria-label={`${faq.question} - ${openIndex === index ? "Fechar" : "Abrir"} resposta`}
                >
                  <h3
                    id={`faq-question-${index}`}
                    className="text-lg sm:text-xl font-bold text-primary-dark pr-6 leading-relaxed group-hover:text-primary-dark transition-colors duration-300"
                  >
                    {faq.question}
                  </h3>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                      openIndex === index
                        ? "bg-primary text-white"
                        : "bg-primary text-white group-hover:bg-primary-dark"
                    }`}
                  >
                    <svg
                      className={`w-5 h-5 transform transition-transform duration-300 ${
                        openIndex === index ? "rotate-180" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </div>
                </button>

                <div
                  id={`faq-answer-${index}`}
                  className={`overflow-hidden transition-all duration-500 ${
                    openIndex === index
                      ? "max-h-96 opacity-100"
                      : "max-h-0 opacity-0"
                  }`}
                  role="region"
                  aria-labelledby={`faq-question-${index}`}
                >
                  <div className="px-8 pb-6">
                    <div className="border-t border-gray-100 pt-6">
                      <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                        {faq.answer}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {rightColumnFAQs.map((faq, index) => {
              const adjustedIndex = index + midpoint;
              return (
                <div
                  key={adjustedIndex}
                  className="bg-white rounded-3xl shadow-lg hover:shadow-2xl overflow-hidden transition-all duration-500 border border-gray-100"
                >
                  <button
                    onClick={() => toggleFAQ(adjustedIndex)}
                    className="w-full px-8 py-6 text-left flex justify-between items-start hover:bg-gray-50 transition-colors duration-300 group"
                  >
                    <h3 className="text-lg sm:text-xl font-bold text-primary-dark pr-6 leading-relaxed group-hover:text-primary-dark transition-colors duration-300">
                      {faq.question}
                    </h3>
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                        openIndex === adjustedIndex
                          ? "bg-primary text-white"
                          : "bg-primary text-white group-hover:bg-primary-dark"
                      }`}
                    >
                      <svg
                        className={`w-5 h-5 transform transition-transform duration-300 ${
                          openIndex === adjustedIndex ? "rotate-180" : ""
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </div>
                  </button>

                  <div
                    className={`overflow-hidden transition-all duration-500 ${
                      openIndex === adjustedIndex
                        ? "max-h-96 opacity-100"
                        : "max-h-0 opacity-0"
                    }`}
                  >
                    <div className="px-8 pb-6">
                      <div className="border-t border-gray-100 pt-6">
                        <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div className="text-center mt-20 sm:mt-24">
          <div className="bg-white rounded-3xl shadow-xl p-8 sm:p-12 border border-gray-100">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary rounded-full mb-6">
              <svg
                className="w-8 h-8 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-primary-dark mb-4">
              Não encontrou a resposta que procurava?
            </h3>
            <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto">
              Entre em contato para esclarecer suas dúvidas e receber orientação
              jurídica sobre o seu caso.
            </p>
            <a
              href="/contato"
              className="inline-flex items-center justify-center bg-primary text-white px-10 py-4 rounded-2xl font-bold hover:bg-primary-dark transition-all duration-300 text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1"
            >
              <svg
                className="w-5 h-5 mr-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              Entre em Contato
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
