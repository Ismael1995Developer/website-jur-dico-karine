"use client";

import Link from "next/link";
import { User, MessageCircle } from "lucide-react";
import MobileMenuButton from "./MobileMenuButton";
import { LEGISPRO_LOGIN_URL } from "@/config/lawyer";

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
      {/* Mobile Login Icon */}
      <a
        href={LEGISPRO_LOGIN_URL}
        className="text-gray-700 hover:text-primary-dark transition-colors duration-200 p-1.5 flex-shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
        title="Sistema"
        aria-label="Sistema"
      >
        <User className="h-4 w-4" />
      </a>

      {/* Mobile Message Icon */}
      <Link
        href="/contato"
        className="text-gray-700 hover:text-primary-dark transition-colors duration-200 p-1.5 flex-shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
        title="Enviar Mensagem"
      >
        <MessageCircle className="h-4 w-4" />
      </Link>

      {/* Mobile menu button */}
      <div className="flex-shrink-0">
        <MobileMenuButton isMenuOpen={isMenuOpen} onToggle={onToggleMenu} />
      </div>
    </div>
  );
}
