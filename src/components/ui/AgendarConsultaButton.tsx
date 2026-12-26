"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import { ROTULO_AGENDAR } from "@/config/cta";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { usePathname } from "next/navigation";

interface AgendarConsultaButtonProps {
  href?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  /** Vira o `location` do evento `schedule_click` no GA4. */
  trackingContext?: string;
  trackingPosition?: string;
  trackingLabel?: string;
  /** Mantido por compatibilidade: o rótulo é sempre o padrão. */
  useDefaultText?: boolean;
}

export default function AgendarConsultaButton({
  href = APPOINTMENT_LINK,
  className,
  children,
  variant = "primary",
  size = "lg",
  onClick,
  trackingContext,
  trackingLabel,
}: AgendarConsultaButtonProps) {
  const { trackAppointment } = useBehaviorTracking();
  const pathname = usePathname();

  const baseClasses =
    "rounded-lg font-bold transition-all duration-300 inline-block text-center";

  const variantClasses = {
    primary:
      "bg-primary text-white hover:bg-primary-dark active:bg-primary-dark/90",
    secondary:
      "bg-white text-primary-dark hover:bg-gray-50 active:bg-gray-100 border-2 border-primary/60",
    outline:
      "border-2 border-primary text-primary-dark hover:bg-primary hover:text-white",
  };

  const sizeClasses = {
    sm: "px-4 py-2 text-sm",
    md: "px-6 py-3 text-base",
    lg: "px-8 py-4 text-lg",
  };

  const buttonClasses = cn(
    baseClasses,
    variantClasses[variant],
    sizeClasses[size],
    className,
  );

  const buttonText = children || ROTULO_AGENDAR;

  // O GA4 (schedule_click) é registrado pelo listener delegado de
  // lib/analytics.ts; aqui só o CRM do site (behavior intelligence).
  const handleClick = () => {
    trackAppointment({
      origin: pathname || window.location.pathname,
      label:
        trackingLabel ||
        (typeof buttonText === "string" ? buttonText : "agendar-consulta"),
      elementType: href.startsWith("http") ? "link" : "button",
    });

    // Executar onClick customizado se fornecido
    if (onClick) {
      onClick();
    }
  };

  if (onClick) {
    return (
      <button
        onClick={handleClick}
        className={buttonClasses}
        data-track-location={trackingContext}
      >
        {buttonText}
      </button>
    );
  }

  // Se for link externo (Google Calendar), usar <a> ao invés de <Link>
  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={buttonClasses}
        data-track-location={trackingContext}
      >
        {buttonText}
      </a>
    );
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      className={buttonClasses}
      data-track-location={trackingContext}
    >
      {buttonText}
    </Link>
  );
}
