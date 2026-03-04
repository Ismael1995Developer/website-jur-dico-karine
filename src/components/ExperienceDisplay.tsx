"use client";

interface ExperienceDisplayProps {
  variant?: "hero" | "about" | "about-home" | "inline";
  showLabel?: boolean;
  showFounded?: boolean;
  className?: string;
}

export default function ExperienceDisplay({
  variant = "hero",
  showLabel = true,
  showFounded = false,
  className = "",
}: ExperienceDisplayProps) {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "ExperienceDisplay.tsx:15",
        message: "ExperienceDisplay render start",
        data: { variant, showLabel, showFounded },
        timestamp: Date.now(),
        hypothesisId: "B7",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  // Data de fundação do escritório
  const foundedDate = "janeiro de 2022";
  const foundedYear = 2022;
  const foundedMonth = 1; // janeiro = 1 (1-indexed)

  // Cálculo automático dos anos de experiência
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // getMonth() retorna 0-11, então +1

  // Calcula a diferença em anos
  let yearsOfExperience = currentYear - foundedYear;

  // Se ainda não chegou no mês de janeiro do ano atual, subtrai 1
  if (currentMonth < foundedMonth) {
    yearsOfExperience -= 1;
  }

  // Garante que nunca seja negativo e força 3 anos (2022-2025 = 3 anos)
  yearsOfExperience = Math.max(3, yearsOfExperience);

  const getVariantStyles = () => {
    switch (variant) {
      case "hero":
        return {
          number: "text-xl sm:text-2xl md:text-3xl font-bold text-white mb-1",
          label:
            "text-[10px] leading-[1.3] sm:text-sm font-medium text-white px-1",
          container:
            "text-center bg-black/60 backdrop-blur-sm rounded-lg p-3 sm:p-4 border border-white/20 flex flex-col items-center justify-center min-h-[75px] sm:min-h-[85px] w-full",
        };
      case "about":
        return {
          number: "text-2xl font-bold text-primary-dark mb-2",
          label: "text-xs sm:text-sm text-gray-800",
          container: "text-center",
        };
      case "about-home":
        return {
          number: "text-2xl font-bold text-white mb-2",
          label: "text-xs sm:text-sm text-white",
          container: "text-center",
        };
      case "inline":
        return {
          number: "font-bold",
          label: "text-sm",
          container: "inline",
        };
      default:
        return {
          number: "text-xl font-bold",
          label: "text-sm",
          container: "text-center",
        };
    }
  };

  const styles = getVariantStyles();

  if (variant === "inline") {
    return (
      <span className={`${styles.container} ${className}`}>
        <span className={styles.number}>{yearsOfExperience}+</span>
        {showLabel && (
          <span className={styles.label}> anos de experiência</span>
        )}
      </span>
    );
  }

  return (
    <div className={`${styles.container} ${className}`}>
      <div className={styles.number}>{yearsOfExperience}+</div>
      {showLabel && <div className={styles.label}>Anos de Experiência</div>}
      {showFounded && (
        <div className="text-xs text-gray-700 mt-1">
          Fundado em {foundedDate}
        </div>
      )}
    </div>
  );
}
