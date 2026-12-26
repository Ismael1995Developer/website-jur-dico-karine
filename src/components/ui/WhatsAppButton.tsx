"use client";

import {
  ROTULO_WHATSAPP,
  WHATSAPP_NUMERO,
  WHATSAPP_MENSAGEM_PADRAO,
} from "@/config/cta";
import { cn } from "@/lib/utils";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { usePathname } from "next/navigation";

interface WhatsAppButtonProps {
  phoneNumber?: string;
  message?: string;
  className?: string;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  /** Vira o `location` do evento `whatsapp_click` no GA4. */
  trackingContext?: string;
}

export default function WhatsAppButton({
  phoneNumber = WHATSAPP_NUMERO,
  message = WHATSAPP_MENSAGEM_PADRAO,
  className,
  children = ROTULO_WHATSAPP,
  variant = "primary",
  size = "lg",
  onClick,
  trackingContext,
}: WhatsAppButtonProps) {
  const { trackWhatsApp } = useBehaviorTracking();
  const pathname = usePathname();

  const baseClasses =
    "rounded-lg font-semibold transition-colors duration-200 inline-block text-center";

  const variantClasses = {
    primary:
      "border-2 border-white text-white hover:bg-white hover:text-primary-dark",
    secondary: "bg-primary text-white hover:bg-primary-dark",
    outline: "bg-primary text-white hover:bg-primary-dark",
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

  const whatsappUrl = `https://wa.me/${phoneNumber}${message ? `?text=${encodeURIComponent(message)}` : ""}`;

  const handleClick = () => {
    // Rastrear clique no WhatsApp
    trackWhatsApp({
      origin: pathname || window.location.pathname,
      label: typeof children === "string" ? children : "whatsapp-button",
      elementType: onClick ? "button" : "link",
    });

    if (onClick) {
      onClick();
    }
  };

  if (onClick) {
    return (
      <button onClick={handleClick} className={buttonClasses}>
        {children}
      </button>
    );
  }

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClasses}
      onClick={handleClick}
      data-track-location={trackingContext}
    >
      {children}
    </a>
  );
}
