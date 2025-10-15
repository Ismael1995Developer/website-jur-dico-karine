"use client";

import Link from "next/link";
import { MapPin, ArrowRight, Scale } from "lucide-react";

export default function CidadesAtuacao() {
  const cidades = [
    {
      nome: "Caxias do Sul",
      slug: "caxias-do-sul",
      destaque: true,
      icon: "⚖️",
    },
    {
      nome: "Flores da Cunha",
      slug: "flores-da-cunha",
      destaque: false,
      icon: "🏛️",
    },
    {
      nome: "São Marcos",
      slug: "sao-marcos",
      destaque: false,
      icon: "⚖️",
    },
    {
      nome: "Bento Gonçalves",
      slug: "bento-goncalves",
      destaque: false,
      icon: "🏛️",
    },
    {
      nome: "Farroupilha",
      slug: "farroupilha",
      destaque: false,
      icon: "⚖️",
    },
  ];

  return (
    <section
      className="py-16 bg-gradient-to-br from-gray-50 to-white"
      aria-label="Regiões de Atuação"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center p-2 bg-primary/10 rounded-full mb-4">
            <MapPin className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
            Atuação em Direito Trabalhista
          </h2>
          <p className="text-lg text-gray-600 max-w-3xl mx-auto">
            Atendimento especializado em Direito do Trabalho nas principais
            cidades da Serra Gaúcha. Experiência local com qualidade jurídica.
          </p>
        </div>

        {/* Grid de Cidades */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {cidades.map((cidade) => (
            <div key={cidade.slug}>
              <Link
                href={`/atuacao/${cidade.slug}`}
                className={`block group relative overflow-hidden rounded-xl transition-all duration-300 hover:shadow-xl ${
                  cidade.destaque
                    ? "bg-gradient-to-br from-primary to-primary-dark text-white"
                    : "bg-white border-2 border-gray-200 hover:border-primary"
                }`}
              >
                <div className="p-6">
                  {/* Ícone */}
                  <div className="text-4xl mb-4 transform group-hover:scale-110 transition-transform duration-300">
                    {cidade.icon}
                  </div>

                  {/* Nome da Cidade */}
                  <h3
                    className={`text-lg font-bold mb-2 ${
                      cidade.destaque ? "text-white" : "text-gray-900"
                    }`}
                  >
                    {cidade.nome}
                  </h3>

                  {/* Badge */}
                  <div
                    className={`inline-flex items-center text-xs font-medium px-2 py-1 rounded-full mb-3 ${
                      cidade.destaque
                        ? "bg-white/20 text-white"
                        : "bg-primary/10 text-primary"
                    }`}
                  >
                    <Scale className="w-3 h-3 mr-1" />
                    Direito Trabalhista
                  </div>

                  {/* Link */}
                  <div
                    className={`flex items-center text-sm font-medium ${
                      cidade.destaque
                        ? "text-white"
                        : "text-primary group-hover:text-primary-dark"
                    }`}
                  >
                    Saiba mais
                    <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>

                {/* Decoração */}
                {cidade.destaque && (
                  <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10"></div>
                )}
              </Link>
            </div>
          ))}
        </div>

        {/* Footer da Seção */}
        <div className="text-center mt-10">
          <p className="text-sm text-gray-600">
            <strong className="text-gray-900">OAB/RS 137.760</strong> - Atuação
            ética e profissional em toda a região
          </p>
        </div>
      </div>
    </section>
  );
}
