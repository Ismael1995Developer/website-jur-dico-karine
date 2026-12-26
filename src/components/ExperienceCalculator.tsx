"use client";

import { LAWYER_CONFIG } from "@/config/lawyer";

interface ExperienceCalculatorProps {
  foundingDate: string; // Data de fundação no formato YYYY-MM-DD
  className?: string;
  showPlus?: boolean; // Se deve mostrar o "+" após o número
  textColor?: string;
  backgroundColor?: string;
  size?: "sm" | "md" | "lg";
  variant?: "box" | "text" | "inline";
}

/**
 * Anos completos desde `foundingDate` (AAAA-MM-DD), lida como data local:
 * `new Date("2022-01-01")` seria meia-noite UTC, que no Brasil ainda é o dia
 * anterior.
 */
export function calcularAnosDeAtuacao(
  foundingDate: string,
  agora: Date = new Date(),
): number {
  const [ano, mes, dia] = foundingDate.split("-").map(Number);
  if (!ano || !mes || !dia) return 0;
  let anos = agora.getFullYear() - ano;
  const mesAtual = agora.getMonth() + 1;
  if (mesAtual < mes || (mesAtual === mes && agora.getDate() < dia)) anos--;
  return Math.max(0, anos);
}

export default function ExperienceCalculator({
  foundingDate,
  className = "",
  showPlus = true,
  textColor = "text-white",
  backgroundColor = "bg-red-600",
  size = "md",
  variant = "box",
}: ExperienceCalculatorProps) {
  // Calculado já na renderização (inclusive no servidor): antes o estado
  // começava em 0 e o HTML saía como "0+ anos" até o JavaScript rodar.
  const years = calcularAnosDeAtuacao(foundingDate);

  const getSizeClasses = () => {
    switch (size) {
      case "sm":
        return {
          container: "px-2 py-1",
          number: "text-lg",
          text: "text-xs",
        };
      case "lg":
        return {
          container: "px-6 py-3",
          number: "text-3xl",
          text: "text-sm",
        };
      default: // md
        return {
          container: "px-4 py-2",
          number: "text-2xl",
          text: "text-sm",
        };
    }
  };

  const sizeClasses = getSizeClasses();

  if (variant === "text") {
    return (
      <span className={`${className}`}>
        {years}
        {showPlus && "+"}
      </span>
    );
  }

  if (variant === "inline") {
    return (
      <span className={`${className} ${textColor}`}>
        {years}
        {showPlus && "+"}
      </span>
    );
  }

  // Variant 'box' (padrão)
  return (
    <div
      className={`${backgroundColor} ${sizeClasses.container} rounded-lg ${className}`}
    >
      <div className="flex items-center space-x-2">
        <span className={`${sizeClasses.number} font-bold ${textColor}`}>
          {years}
          {showPlus && "+"}
        </span>
        <span className={`${sizeClasses.text} ${textColor} font-medium`}>
          Anos de Experiência
        </span>
      </div>
    </div>
  );
}

// Hook para usar o cálculo de experiência
export function useExperience(foundingDate: string) {
  return calcularAnosDeAtuacao(foundingDate);
}

// Componente específico para o escritório da Dra. Karine Paulino
export function KarinePaulinoExperience({
  className = "",
  variant = "box",
  size = "md",
}: Omit<ExperienceCalculatorProps, "foundingDate">) {
  return (
    <ExperienceCalculator
      foundingDate={LAWYER_CONFIG.foundingDate}
      className={className}
      variant={variant}
      size={size}
      backgroundColor="bg-red-600"
      textColor="text-white"
      showPlus={true}
    />
  );
}
