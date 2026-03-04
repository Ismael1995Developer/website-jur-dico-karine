import Link from "next/link";
import Image from "next/image";
import { MessageCircle, Instagram, Linkedin } from "lucide-react";
import CookieManager from "./CookieManager";
import DeveloperBanner from "./ui/DeveloperBanner";
import ExperienceDisplay from "./ExperienceDisplay";
import { getAppointmentButtonText } from "@/lib/appointment-button-texts";

export default function Footer() {
  // #region agent log
  try {
    fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Footer.tsx:10',message:'Footer render start',data:{hasExperienceDisplay:typeof ExperienceDisplay,hasCookieManager:typeof CookieManager,hasDeveloperBanner:typeof DeveloperBanner},timestamp:Date.now(),hypothesisId:'B3'})}).catch(()=>{});
  } catch(e) {}
  // #endregion
  const currentYear = new Date().getFullYear();

  const policies = [
    { name: "Política de Cookie", href: "/politicas/cookie", icon: "🍪" },
    { name: "Termos de Uso", href: "/politicas/termos", icon: "📄" },
    {
      name: "Política de Privacidade",
      href: "/politicas/privacidade",
      icon: "🔒",
    },
    {
      name: "Advocacia Ética Conforme OAB",
      href: "/politicas/etica-oab",
      icon: "⚖️",
    },
    {
      name: "Política de Atendimento Online",
      href: "/politicas/atendimento-online",
      icon: "💻",
    },
    {
      name: "Política de Atendimento Virtual",
      href: "/politicas/atendimento-virtual",
      icon: "📱",
    },
    {
      name: "Política de Comunicação e Contato",
      href: "/politicas/comunicacao-contato",
      icon: "💬",
    },
  ];

  return (
    <footer
      className="bg-black text-white w-full"
      role="contentinfo"
      aria-label="Rodapé do site"
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Coluna 1: SOBRE */}
          <div className="lg:col-span-1">
            <h3 className="text-lg font-bold mb-4 text-white">
              Dra. Karine Paulino
            </h3>
            <p className="text-white mb-4 leading-relaxed text-sm">
              Advogada especializada com mais de{" "}
              {/* #region agent log */}
              {(() => {
                try {
                  fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Footer.tsx:57',message:'Before ExperienceDisplay',data:{},timestamp:Date.now(),hypothesisId:'B3'})}).catch(()=>{});
                } catch(e) {}
                return null;
              })()}
              {/* #endregion */}
              <ExperienceDisplay
                variant="inline"
                key="experience"
                showLabel={false}
                className="text-white font-semibold"
              />{" "}
              anos de experiência em Direito do Trabalho, Família e Penal.
              Defendendo seus direitos com ética e dedicação.
            </p>
            <div className="bg-gray-800 rounded-lg p-3">
              <div className="flex items-center space-x-3">
                <div>
                  <p className="text-white font-semibold text-sm">
                    OAB/RS 137.760
                  </p>
                  <p className="text-gray-100 text-xs">Registro Ativo</p>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna 2: CONTATO */}
          <div>
            <h3 className="text-lg font-bold mb-4 text-white">Contato</h3>
            <div className="space-y-3">
              <div className="flex items-start space-x-3">
                <div className="w-4 h-4 text-secondary flex-shrink-0 mt-1">
                  <svg fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                    <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                  </svg>
                </div>
                <div>
                  <p className="text-white text-sm">
                    advkarinecorreia@gmail.com
                  </p>
                </div>
              </div>
              <div className="flex items-start space-x-3">
                <div className="w-4 h-4 text-secondary flex-shrink-0 mt-1">
                  <svg fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.01 1.01l-1.5 2.5a1 1 0 01-.8.4H2a1 1 0 01-1-1V3z" />
                    <path d="M4 1a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.01 1.01l-1.5 2.5a1 1 0 01-.8.4H4a1 1 0 01-1-1V1z" />
                  </svg>
                </div>
                <div>
                  <p className="text-white text-sm">+55 (54) 9214-3922</p>
                  <p className="text-white text-xs">WhatsApp</p>
                </div>
              </div>
              <div className="flex items-start space-x-3">
                <div className="w-4 h-4 text-secondary flex-shrink-0 mt-1">
                  <svg fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
                <div>
                  <p className="text-white text-sm">Caxias do Sul - RS</p>
                </div>
              </div>
              <div className="flex items-start space-x-3">
                <div className="w-4 h-4 text-secondary flex-shrink-0 mt-1">
                  <svg fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-white text-sm">Seg. a Sex., 9h às 18h</p>
                  <a
                    href="https://calendar.app.google/qaGD7BLZwWuPNpaH9"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-secondary hover:text-white transition-colors duration-200 text-sm font-semibold mt-1 inline-block"
                  >
                    📅 {getAppointmentButtonText("footer", "footer-link")}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna 3: SERVIÇOS */}
          <div>
            <h3 className="text-lg font-bold mb-4 text-white">Serviços</h3>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/servicos/trabalho"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito do Trabalho
                </Link>
              </li>
              <li>
                <Link
                  href="/servicos/familia"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito de Família
                </Link>
              </li>
              <li>
                <Link
                  href="/servicos/penal"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito Penal
                </Link>
              </li>
              <li>
                <Link
                  href="/servicos/civel"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito Civil
                </Link>
              </li>
              <li>
                <Link
                  href="/servicos/previdenciario"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito Previdenciário
                </Link>
              </li>
              <li>
                <Link
                  href="/servicos/empresarial"
                  className="text-white hover:text-secondary transition-colors duration-200 text-sm"
                >
                  Direito Empresarial
                </Link>
              </li>
            </ul>
          </div>

          {/* Coluna 4: REDES SOCIAIS E POLÍTICAS */}
          <div>
            <h3 className="text-lg font-bold mb-4 text-white">Siga-nos</h3>
            <div className="flex space-x-3 mb-6">
              <a
                href="https://wa.me/555492143922"
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 bg-gray-800 rounded-full flex items-center justify-center hover:bg-secondary hover:scale-110 transition-all duration-200"
                aria-label="WhatsApp"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
              <a
                href="https://www.instagram.com/advkarinepaulino/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 bg-gray-800 rounded-full flex items-center justify-center hover:bg-secondary hover:scale-110 transition-all duration-200"
                aria-label="Instagram"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href="https://www.linkedin.com/in/karine-alves-paulino-6062121b6/?originalSubdomain=br"
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 bg-gray-800 rounded-full flex items-center justify-center hover:bg-secondary hover:scale-110 transition-all duration-200"
                aria-label="LinkedIn"
              >
                <Linkedin className="h-4 w-4" />
              </a>
            </div>

            <h4 className="text-base font-semibold mb-3 text-white">
              Políticas
            </h4>
            <ul className="space-y-1">
              {policies.slice(0, 3).map((policy) => (
                <li key={policy.name}>
                  <Link
                    href={policy.href}
                    className="text-white hover:text-secondary text-xs transition-colors duration-200"
                  >
                    {policy.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/politicas/atendimento-virtual"
                  className="text-white hover:text-secondary text-xs transition-colors duration-200"
                >
                  Política de Atendimento Virtual
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Badges e Certificações */}
        <div className="border-t border-gray-700 mt-8 pt-8">
          <div className="text-center mb-6">
            <h3 className="text-lg font-bold text-white mb-2">
              Certificações e Segurança
            </h3>
            <p className="text-white text-sm">
              Profissional credenciada e site seguro
            </p>
          </div>

          <div className="flex flex-wrap justify-center items-center gap-4 mb-8">
            {/* Badge OAB */}
            <div className="flex items-center space-x-3 bg-gray-800 px-4 py-3 rounded-lg hover:bg-gray-700 transition-all duration-200">
              <div className="flex-shrink-0">
                <Image
                  src="/images/Selo-da-OAB.webp"
                  alt="Selo OAB"
                  width={48}
                  height={48}
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div className="text-left">
                <p className="text-white font-bold text-sm">OAB/RS 137.760</p>
                <p className="text-white text-xs">Registro Ativo</p>
              </div>
            </div>

            {/* Badge LGPD */}
            <div className="flex items-center space-x-3 bg-gray-800 px-4 py-3 rounded-lg hover:bg-gray-700 transition-all duration-200">
              <div className="flex-shrink-0">
                <Image
                  src="/images/Selo-Logo-lgpd.webp"
                  alt="Selo LGPD"
                  width={48}
                  height={48}
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div className="text-left">
                <p className="text-white font-bold text-sm">LGPD</p>
                <p className="text-white text-xs">Dados Protegidos</p>
              </div>
            </div>

            {/* Badge SSL */}
            <div className="flex items-center space-x-3 bg-gray-800 px-4 py-3 rounded-lg hover:bg-gray-700 transition-all duration-200">
              <div className="flex-shrink-0">
                <Image
                  src="/images/selo-ssl.webp"
                  alt="Selo SSL"
                  width={48}
                  height={48}
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div className="text-left">
                <p className="text-white font-bold text-sm">SSL</p>
                <p className="text-white text-xs">Site Seguro</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="bg-black border-t border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex flex-col lg:flex-row justify-between items-center space-y-3 lg:space-y-0">
            <div className="text-center lg:text-left">
              <p className="text-xs text-white">
                © {currentYear} Dra. Karine Paulino - Advogada. Todos os
                direitos reservados.
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <p className="text-white text-xs font-semibold">OAB/RS 137.760</p>
              <p className="text-white text-xs">Caxias do Sul - RS</p>
            </div>
            {/* #region agent log */}
            {(() => {
              try {
                fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Footer.tsx:340',message:'Before CookieManager',data:{},timestamp:Date.now(),hypothesisId:'B3'})}).catch(()=>{});
              } catch(e) {}
              return null;
            })()}
            {/* #endregion */}
            <CookieManager />
          </div>
        </div>
      </div>
      {/* Developer Banner */}
      {/* #region agent log */}
      {(() => {
        try {
          fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Footer.tsx:345',message:'Before DeveloperBanner',data:{},timestamp:Date.now(),hypothesisId:'B3'})}).catch(()=>{});
        } catch(e) {}
        return null;
      })()}
      {/* #endregion */}
      <DeveloperBanner />
    </footer>
  );
}
