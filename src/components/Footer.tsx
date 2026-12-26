import Link from "next/link";
import { Clock, Instagram, Linkedin, Mail, MapPin, Phone } from "lucide-react";
import CookieManager from "./CookieManager";
import DeveloperBanner from "./ui/DeveloperBanner";
import WhatsAppIcon from "./ui/WhatsAppIcon";
import { ROTULO_AGENDAR, whatsappUrl } from "@/config/cta";
import { HORARIO_TEXTO } from "@/config/horario";
import { APPOINTMENT_LINK } from "@/config/lawyer";
import { EMAIL, OAB, OFFICE_ADDRESS_TEXT } from "@/data/escritorio";

const AREAS = [
  { nome: "Direito do Trabalho", href: "/servicos/trabalho" },
  { nome: "Direito de Família", href: "/servicos/familia" },
  { nome: "Direito Previdenciário", href: "/servicos/previdenciario" },
  { nome: "Direito Cível", href: "/servicos/civel" },
  { nome: "Direito Penal", href: "/servicos/penal" },
  { nome: "Direito Empresarial", href: "/servicos/empresarial" },
];

const POLITICAS = [
  { nome: "Política de Privacidade", href: "/politicas/privacidade" },
  { nome: "Política de Cookies", href: "/politicas/cookie" },
  { nome: "Termos de Uso", href: "/politicas/termos" },
  { nome: "Atendimento virtual", href: "/politicas/atendimento-virtual" },
  { nome: "Atendimento online", href: "/politicas/atendimento-online" },
  { nome: "Comunicação e contato", href: "/politicas/comunicacao-contato" },
  { nome: "Ética profissional (OAB)", href: "/politicas/etica-oab" },
];

// Cores do rodapé: `text-neutral-white`/`text-gray-300` em vez de
// `text-white` (o globals.css força sombra preta em `.text-white`).
const LINK =
  "text-sm text-gray-300 no-underline transition-colors hover:text-neutral-white";

/**
 * Rodapé enxuto: quem é, contato (com horário real), áreas e políticas.
 * Componente de servidor (exceto o gerenciador de cookies).
 */
export default function Footer() {
  const anoAtual = new Date().getFullYear();

  return (
    <footer
      className="w-full bg-black text-neutral-white [&_p]:mb-0"
      role="contentinfo"
      aria-label="Rodapé do site"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_1fr]">
          {/* Sobre */}
          <div>
            <p className="text-lg font-bold">Dra. Karine Paulino</p>
            <p className="mt-1 text-sm text-gray-300">Advogada · {OAB}</p>
            <p className="mt-4 text-sm leading-relaxed text-gray-300">
              Escritório em Caxias do Sul/RS, com atuação principal em Direito
              do Trabalho e atendimento em Família, Previdenciário, Cível e
              Penal.
            </p>
            <div className="mt-4 flex gap-3">
              <a
                href="https://www.instagram.com/advkarinepaulino/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram (abre em nova aba)"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-200 hover:bg-gray-700"
              >
                <Instagram className="h-5 w-5" aria-hidden="true" />
              </a>
              <a
                href="https://www.linkedin.com/in/karine-alves-paulino-6062121b6/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn (abre em nova aba)"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-gray-200 hover:bg-gray-700"
              >
                <Linkedin className="h-5 w-5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Contato */}
          <div>
            <p className="text-base font-bold">Contato</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex gap-3">
                <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <a
                  href={whatsappUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-track-location="footer"
                  className={LINK}
                >
                  (54) 99214-3922 · WhatsApp
                </a>
              </li>
              <li className="flex gap-3">
                <Phone
                  className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
                <a href="tel:+5554992143922" className={LINK}>
                  (54) 99214-3922
                </a>
              </li>
              <li className="flex gap-3">
                <Mail
                  className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
                <a href={`mailto:${EMAIL}`} className={`${LINK} break-all`}>
                  {EMAIL}
                </a>
              </li>
              <li className="flex gap-3 text-gray-300">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
                <span>{OFFICE_ADDRESS_TEXT}</span>
              </li>
              <li className="flex gap-3 text-gray-300">
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                  aria-hidden="true"
                />
                <span>{HORARIO_TEXTO}</span>
              </li>
            </ul>
            <Link
              href={APPOINTMENT_LINK}
              data-track-location="footer"
              className="mt-4 inline-block text-sm font-semibold text-secondary no-underline hover:underline"
            >
              {ROTULO_AGENDAR} →
            </Link>
          </div>

          {/* Áreas */}
          <nav aria-label="Áreas de atuação">
            <p className="text-base font-bold">Áreas de atuação</p>
            <ul className="mt-4 space-y-2">
              {AREAS.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className={LINK}>
                    {a.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Institucional */}
          <nav aria-label="Institucional">
            <p className="text-base font-bold">Institucional</p>
            <ul className="mt-4 space-y-2">
              <li>
                <Link href="/quem-somos" className={LINK}>
                  Quem somos
                </Link>
              </li>
              <li>
                <Link href="/blog" className={LINK}>
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/contato" className={LINK}>
                  Contato
                </Link>
              </li>
              <li>
                <Link href="/alerta-de-golpes" className={LINK}>
                  Alerta de golpes
                </Link>
              </li>
              {POLITICAS.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className={LINK}>
                    {p.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      {/* Barra inferior */}
      <div className="border-t border-gray-800">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-gray-300 sm:px-6 lg:flex-row lg:px-8">
          <p>
            © {anoAtual} Dra. Karine Paulino – Advogada · {OAB} · CNPJ
            67.112.211/0001-97
          </p>
          <CookieManager />
        </div>
      </div>
      <DeveloperBanner />
    </footer>
  );
}
