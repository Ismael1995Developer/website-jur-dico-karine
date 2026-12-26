"use client";

import { useState, useEffect } from "react";
import { Lawyer, LawyerSpecialization } from "@/types/lawyers";
import { bookingService, Lawyer as ApiLawyer } from "@/services/booking";

interface LawyerSelectorProps {
  selectedLawyer: Lawyer | null;
  onLawyerSelect: (lawyer: Lawyer | null) => void;
  selectedSpecialization?: LawyerSpecialization | null;
  onSpecializationSelect?: (
    specialization: LawyerSpecialization | null,
  ) => void;
  className?: string;
}

// Função auxiliar para converter Lawyer da API para Lawyer do tipo local
function mapApiLawyerToLocal(apiLawyer: ApiLawyer): Lawyer {
  // A API local (/api/lawyers) retorna as áreas do escritório no campo
  // `specializations` (array). Usamos esse array quando presente; caso
  // contrário, caímos no antigo campo `specialization` (string).
  const rawSpecs = (
    apiLawyer as unknown as {
      specializations?: LawyerSpecialization[];
    }
  ).specializations;

  const specializations: LawyerSpecialization[] =
    Array.isArray(rawSpecs) && rawSpecs.length > 0
      ? rawSpecs
      : apiLawyer.specialization
        ? [
            {
              id: 1,
              name: apiLawyer.specialization,
              slug: apiLawyer.specialization.toLowerCase().replace(/\s+/g, "-"),
              description: `Atuação em ${apiLawyer.specialization}`,
              color: "#8B0000",
              is_active: true,
            },
          ]
        : [];

  return {
    id: apiLawyer.id,
    name: apiLawyer.name,
    phone: apiLawyer.phone || "",
    whatsapp: apiLawyer.whatsapp || apiLawyer.phone || "",
    oab_number: apiLawyer.oab_number || "",
    oab_state: apiLawyer.oab_state || "",
    experience_years: 3, // Valor padrão, pode ser ajustado quando a API retornar
    is_active: apiLawyer.is_active,
    specializations,
    availability: {
      id: 1,
      lawyer_id: apiLawyer.id,
      day_of_week: 1,
      start_time: "08:00",
      end_time: "18:00",
      is_available: true,
      max_appointments_per_day: 10,
      appointment_duration_minutes: 60,
    },
    rating: 4.9, // Valor padrão
    total_cases: 0,
    success_rate: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export default function LawyerSelector({
  selectedLawyer,
  onLawyerSelect,
  selectedSpecialization,
  onSpecializationSelect,
  className = "",
}: LawyerSelectorProps) {
  const [lawyers, setLawyers] = useState<Lawyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSpecializations, setShowSpecializations] = useState(false);

  useEffect(() => {
    fetchLawyers();
  }, []);

  const fetchLawyers = async () => {
    try {
      setLoading(true);
      const response = await bookingService.getLawyers({ active: true });

      if (response.success && response.data) {
        // A API pode retornar data como array direto ou como objeto com lawyers
        let lawyersArray: unknown[] = [];
        const data = response.data as unknown;

        if (Array.isArray(data)) {
          // Se data é um array direto
          lawyersArray = data;
        } else if (
          typeof data === "object" &&
          data !== null &&
          "lawyers" in data &&
          Array.isArray((data as { lawyers: unknown }).lawyers)
        ) {
          // Se data é um objeto com propriedade lawyers (formato Next.js local)
          lawyersArray = (data as { lawyers: unknown[] }).lawyers;
        } else {
          // Tentar acessar como objeto único
          lawyersArray = [data];
        }

        // Converter advogados da API para o formato local
        const mappedLawyers = lawyersArray.map((lawyer) =>
          mapApiLawyerToLocal(lawyer as ApiLawyer),
        );
        setLawyers(mappedLawyers);
      } else {
        setError(response.message || "Erro ao carregar advogados");
      }
    } catch (err) {
      setError("Erro ao carregar advogados");
      console.error("Erro:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleLawyerSelect = (lawyer: Lawyer) => {
    onLawyerSelect(lawyer);

    // Reset especialização quando trocar de advogado
    if (onSpecializationSelect) {
      onSpecializationSelect(null);
    }

    // Mostrar especializações do advogado selecionado
    setShowSpecializations(true);
  };

  const handleSpecializationSelect = (specialization: LawyerSpecialization) => {
    if (onSpecializationSelect) {
      onSpecializationSelect(specialization);
    }
  };

  if (loading) {
    return (
      <div className={`space-y-4 ${className}`}>
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`space-y-4 ${className}`}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800">{error}</p>
          <button
            onClick={fetchLawyers}
            className="mt-2 text-red-600 hover:text-red-800 underline"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-4 sm:space-y-6 ${className}`}>
      {/* Seleção de Advogado */}
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4 sm:mb-6">
          Escolha o Advogado
        </h2>
        <p className="text-sm sm:text-base text-gray-600 mb-4 sm:mb-6">
          Escolha o advogado e área do seu caso. Nossa equipe está pronta para
          atendê-lo com excelência.
        </p>

        <div className="space-y-3 sm:space-y-4">
          {lawyers.map((lawyer) => (
            <div
              key={lawyer.id}
              className={`border-2 rounded-xl p-3 sm:p-4 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-md ${
                selectedLawyer?.id === lawyer.id
                  ? "border-blue-500 bg-blue-50 shadow-md"
                  : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
              }`}
              onClick={() => handleLawyerSelect(lawyer)}
            >
              <div className="flex items-start space-x-3 sm:space-x-4">
                {/* Avatar */}
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm">
                    {lawyer.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                </div>

                {/* Informações */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                      {lawyer.name}
                    </h4>
                    <div className="flex items-center space-x-1 sm:space-x-2">
                      <div className="flex items-center">
                        <span className="text-yellow-400 text-xs">⭐</span>
                        <span className="text-xs text-gray-600 ml-1">
                          {lawyer.rating}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {lawyer.experience_years} anos
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1 mt-1">
                    {lawyer.specializations.slice(0, 2).map((spec) => (
                      <span
                        key={spec.id}
                        className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor: `${spec.color}30`,
                          color: spec.color,
                          textShadow: "0 1px 2px rgba(0, 0, 0, 0.1)",
                        }}
                      >
                        <span className="mr-1">{spec.icon}</span>
                        {spec.name}
                      </span>
                    ))}
                    {lawyer.specializations.length > 2 && (
                      <span className="text-xs text-gray-500">
                        +{lawyer.specializations.length - 2} mais
                      </span>
                    )}
                  </div>
                </div>

                {/* Radio Button */}
                <div className="flex-shrink-0">
                  <div
                    className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center ${
                      selectedLawyer?.id === lawyer.id
                        ? "border-blue-500 bg-blue-500"
                        : "border-gray-300"
                    }`}
                  >
                    {selectedLawyer?.id === lawyer.id && (
                      <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white rounded-full"></div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Seleção de Especialização */}
      {selectedLawyer && showSpecializations && (
        <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
          <h3 className="text-lg sm:text-xl font-semibold text-gray-900 mb-4 sm:mb-6">
            Escolha a Área de Atuação
          </h3>

          <div className="space-y-3 sm:space-y-4">
            {selectedLawyer.specializations.map((specialization) => (
              <div
                key={specialization.id}
                className={`border-2 rounded-lg p-3 sm:p-4 cursor-pointer transition-all duration-200 ${
                  selectedSpecialization?.id === specialization.id
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                }`}
                onClick={() => handleSpecializationSelect(specialization)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 sm:space-x-3">
                    <span className="text-lg sm:text-2xl">
                      {specialization.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-gray-900 text-sm sm:text-base truncate">
                        {specialization.name}
                      </h4>
                      <p className="text-xs sm:text-sm text-gray-600 line-clamp-2">
                        {specialization.description}
                      </p>
                    </div>
                  </div>

                  {/* Radio Button */}
                  <div className="flex-shrink-0 ml-2">
                    <div
                      className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedSpecialization?.id === specialization.id
                          ? "border-blue-500 bg-blue-500"
                          : "border-gray-300"
                      }`}
                    >
                      {selectedSpecialization?.id === specialization.id && (
                        <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white rounded-full"></div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Botão para trocar de advogado */}
      {selectedLawyer && (
        <div className="pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={() => {
              onLawyerSelect(null);
              if (onSpecializationSelect) {
                onSpecializationSelect(null);
              }
              setShowSpecializations(false);
            }}
            className="text-blue-600 hover:text-blue-800 text-sm underline"
          >
            Escolher outro advogado
          </button>
        </div>
      )}
    </div>
  );
}
