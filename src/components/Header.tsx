"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { User, MessageCircle } from "lucide-react";
import MobileHeader from "./MobileHeader";
import MobileMenu from "./MobileMenu";
import MeidasSecurity from "./MeidasSecurity";
import { getAppointmentButtonText } from "@/lib/appointment-button-texts";

export default function Header() {
  // #region agent log
  try {
    fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Header.tsx:18',message:'Header render start',data:{},timestamp:Date.now(),hypothesisId:'B2'})}).catch(()=>{});
  } catch(e) {}
  // #endregion
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Fechar menu quando a tela for redimensionada para desktop
  useEffect(() => {
    let resizeTimeout: NodeJS.Timeout | null = null;
    let rafId: number | null = null;

    const handleResize = () => {
      // Throttle agressivo: só verificar a cada 250ms
      if (resizeTimeout) clearTimeout(resizeTimeout);

      resizeTimeout = setTimeout(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);

        rafId = requestAnimationFrame(() => {
          // Cachear valor antes de RAF para evitar leitura dentro
          const width = window.innerWidth;
          if (width >= 768) {
            setIsMenuOpen(false);
          }
          rafId = null;
        });
      }, 250);
    };

    window.addEventListener("resize", handleResize, { passive: true });
    return () => {
      window.removeEventListener("resize", handleResize);
      if (resizeTimeout) clearTimeout(resizeTimeout);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Fechar menu com tecla Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };

    if (isMenuOpen) {
      document.addEventListener("keydown", handleKeyDown);
      // Prevenir scroll do body quando menu estiver aberto
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isMenuOpen]);

  const navigation = [
    { name: "Início", href: "/" },
    { name: "Quem Somos", href: "/quem-somos" },
    {
      name: "Serviços",
      href: "/servicos",
      submenu: [
        { name: "Direito do Trabalho", href: "/servicos/trabalho" },
        { name: "Direito de Família", href: "/servicos/familia" },
        { name: "Direito Penal", href: "/servicos/penal" },
        { name: "Direito Civil", href: "/servicos/civel" },
        { name: "Direito Previdenciário", href: "/servicos/previdenciario" },
        { name: "Direito Empresarial", href: "/servicos/empresarial" },
      ],
    },
    { name: "Entenda Seus Direitos", href: "/blog" },
    { name: "Contato", href: "/contato" },
  ];

  return (
    <header
      className="bg-white shadow-lg sticky top-0 z-50 w-full"
      role="banner"
      aria-label="Cabeçalho principal do site"
    >
      <MeidasSecurity />
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 md:h-20 header-container">
          {/* Logo Desktop */}
          <div className="flex-shrink-0 hidden md:block">
            <Link href="/" className="flex items-center">
              <Image
                src="/images/logo-tranparente-e-circular.webp"
                alt="Dra. Karine Paulino - Advogada"
                width={60}
                height={60}
                className="h-14 w-14"
                priority
              />
              <div className="ml-4">
                <h1 className="text-xl font-bold text-primary-dark">
                  Advogada - Karine Paulino
                </h1>
                <p className="text-sm text-gray-600">OAB/RS 137.760</p>
              </div>
            </Link>
          </div>

          {/* Logo Mobile */}
          <div className="flex-shrink-0 md:hidden">
            <Link href="/" className="flex items-center gap-3">
              <Image
                src="/images/logo-tranparente-e-circular.webp"
                alt="Dra. Karine Paulino - Advogada"
                width={60}
                height={60}
                className="h-10 w-10 flex-shrink-0"
                priority
              />
              <div className="flex flex-col">
                <h1 className="text-lg font-bold text-primary-dark leading-tight">
                  Dra. Karine Paulino
                </h1>
                <p className="text-xs text-gray-600">OAB/RS 137.760</p>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav
            className="hidden md:flex space-x-8"
            aria-label="Navegação principal do site"
          >
            {navigation.map((item) => (
              <div key={item.name} className="relative group">
                <Link
                  href={item.href}
                  className="text-gray-700 hover:text-primary-dark px-3 py-2 text-sm font-medium transition-colors duration-200"
                >
                  {item.name}
                </Link>

                {/* Submenu */}
                {item.submenu && (
                  <div className="absolute left-0 mt-2 w-64 bg-white rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-[9999] border border-gray-200">
                    <div className="py-1">
                      {item.submenu.map((subItem) => (
                        <Link
                          key={subItem.name}
                          href={subItem.href}
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-neutral-cream hover:text-primary-dark"
                        >
                          {subItem.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* CTA Buttons and Icons */}
          <div className="hidden md:flex items-center space-x-4">
            {/* Login Icon */}
            <a
              href={
                process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
                "https://admin.karinepaulinoadvocacia.com.br/login"
              }
              className="text-gray-700 hover:text-primary-dark transition-colors duration-200 p-2 rounded-lg hover:bg-gray-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Acessar Sistema ERP"
              target="_blank"
              rel="noopener noreferrer"
            >
              <User className="h-5 w-5" />
            </a>

            {/* Message Icon */}
            <Link
              href="/contato"
              className="text-gray-700 hover:text-primary-dark transition-colors duration-200 p-2 rounded-lg hover:bg-gray-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              title="Enviar Mensagem"
            >
              <MessageCircle className="h-5 w-5" />
            </Link>

            {/* CTA Button */}
            <a
              href="https://calendar.app.google/qaGD7BLZwWuPNpaH9"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-primary text-white px-6 py-3 rounded-lg text-sm font-semibold hover:bg-primary-dark transition-colors duration-200 shadow-md min-h-[44px] flex items-center justify-center"
            >
              {getAppointmentButtonText("header", "navigation")}
            </a>
          </div>

          {/* Mobile Icons and Menu */}
          <MobileHeader
            isMenuOpen={isMenuOpen}
            onToggleMenu={() => setIsMenuOpen(!isMenuOpen)}
          />
        </div>

        {/* Mobile Navigation */}
        <MobileMenu
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          navigation={navigation}
        />
      </div>
    </header>
  );
}
