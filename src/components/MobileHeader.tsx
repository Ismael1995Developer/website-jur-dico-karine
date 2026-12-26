"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import MobileMenuButton from "./MobileMenuButton";
import { ROTULO_AGENDAR } from "@/config/cta";

interface MobileHeaderProps {
  isMenuOpen: boolean;
  onToggleMenu: () => void;
}

export default function MobileHeader({
  isMenuOpen,
  onToggleMenu,
}: MobileHeaderProps) {
  return (
    <div className="md:hidden flex flex-row items-center justify-end space-x-2 w-auto mobile-header-flex">
      {/* Agendamento sempre visível no mobile (o login do sistema fica no
          rodapé do menu, para caber na largura de 360-390 px). */}
      <Link
        href="/agendamento"
        data-track-location="header_mobile"
        aria-label={ROTULO_AGENDAR}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white min-h-[40px] flex-shrink-0"
      >
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
        Agendar
      </Link>

      {/* Mobile menu button */}
      <div className="flex-shrink-0">
        <MobileMenuButton isMenuOpen={isMenuOpen} onToggle={onToggleMenu} />
      </div>
    </div>
  );
}
