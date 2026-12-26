"use client";

import { useState } from "react";
import {
  Mail,
  Search,
  Scale,
  ChevronDown,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";

type ConsultaTab = "jusbrasil" | "cnj" | "stf";

const usefulLinks = [
  { label: "Jusbrasil", href: "https://www.jusbrasil.com.br" },
  { label: "Conselho Nacional de Justiça", href: "https://www.cnj.jus.br" },
  { label: "Supremo Tribunal Federal", href: "https://www.stf.jus.br" },
  { label: "Superior Tribunal de Justiça", href: "https://www.stj.jus.br" },
  { label: "Tribunal Superior do Trabalho", href: "https://www.tst.jus.br" },
];

export default function BlogSidebar() {
  const { trackNewsletter, updateUserData } = useBehaviorTracking();

  const [newsletterData, setNewsletterData] = useState({
    nome: "",
    email: "",
    autorizacao: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [consultaTab, setConsultaTab] = useState<ConsultaTab>("jusbrasil");
  const [consultaQuery, setConsultaQuery] = useState("");

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setIsSubmitting(false);
    trackNewsletter(newsletterData.email.trim().toLowerCase());
    updateUserData({
      name: newsletterData.nome.trim(),
      email: newsletterData.email.trim().toLowerCase(),
      consent: newsletterData.autorizacao,
    });
    alert("Inscrição realizada com sucesso!");
    setNewsletterData({ nome: "", email: "", autorizacao: false });
  };

  const handleConsulta = () => {
    const q = consultaQuery.trim();
    if (!q) return;
    const query = encodeURIComponent(q);
    if (consultaTab === "jusbrasil") {
      window.open(`https://www.jusbrasil.com.br/busca?q=${query}`, "_blank");
    } else if (consultaTab === "cnj") {
      window.open("https://www.cnj.jus.br/transparencia/", "_blank");
    } else {
      window.open(
        `https://jurisprudencia.stf.jus.br/pages/search?base=acordaos&sinonimo=true&plural=true&page=1&p=1&q=${query}`,
        "_blank",
      );
    }
  };

  const tabs: { id: ConsultaTab; label: string }[] = [
    { id: "jusbrasil", label: "Jusbrasil" },
    { id: "cnj", label: "CNJ" },
    { id: "stf", label: "STF/STJ" },
  ];

  const placeholders: Record<ConsultaTab, string> = {
    jusbrasil: "Nº do processo ou nome...",
    cnj: "O que deseja consultar...",
    stf: "Tema (ex: alimentos, guarda...)",
  };

  return (
    <div className="space-y-5">
      {/* Newsletter */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Mail className="w-4 h-4 text-primary" />
          <h2 className="text-base font-bold text-primary-dark">
            Receba orientações jurídicas
          </h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          Novidades do escritório e dicas direto no seu e-mail.
        </p>
        <form onSubmit={handleNewsletterSubmit} className="space-y-3">
          <label htmlFor="newsletter-nome" className="sr-only">
            Nome completo
          </label>
          <input
            id="newsletter-nome"
            type="text"
            placeholder="Seu nome completo"
            value={newsletterData.nome}
            onChange={(e) =>
              setNewsletterData((prev) => ({ ...prev, nome: e.target.value }))
            }
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            required
          />
          <label htmlFor="newsletter-email" className="sr-only">
            E-mail
          </label>
          <input
            id="newsletter-email"
            type="email"
            placeholder="Seu melhor e-mail"
            value={newsletterData.email}
            onChange={(e) =>
              setNewsletterData((prev) => ({ ...prev, email: e.target.value }))
            }
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            required
          />
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              id="autorizacao"
              checked={newsletterData.autorizacao}
              onChange={(e) =>
                setNewsletterData((prev) => ({
                  ...prev,
                  autorizacao: e.target.checked,
                }))
              }
              className="mt-0.5"
              required
            />
            <label htmlFor="autorizacao" className="text-xs text-gray-500">
              Autorizo o uso do meu nome e e-mail para envio de conteúdos,
              conforme a LGPD.
            </label>
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-primary-dark transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSubmitting ? "Enviando..." : "Inscrever-se"}
          </button>
        </form>
      </div>

      {/* Consultas processuais — abas */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Search className="w-4 h-4 text-primary" />
          <h2 className="text-base font-bold text-primary-dark">
            Consultas processuais
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Tipo de consulta"
          className="flex gap-1 p-1 bg-gray-100 rounded-lg mb-4"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={consultaTab === t.id}
              onClick={() => setConsultaTab(t.id)}
              className={`flex-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                consultaTab === t.id
                  ? "bg-white text-primary shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <label htmlFor="consulta-input" className="sr-only">
            Termo de consulta
          </label>
          <input
            id="consulta-input"
            type="text"
            placeholder={placeholders[consultaTab]}
            value={consultaQuery}
            onChange={(e) => setConsultaQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleConsulta()}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          />
          <button
            onClick={handleConsulta}
            className="w-full bg-primary text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-primary-dark transition-colors flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            Consultar
          </button>
        </div>
      </div>

      {/* Mais ferramentas — recolhível */}
      <details className="group bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
        <summary className="flex items-center justify-between gap-2 p-5 cursor-pointer list-none select-none">
          <span className="flex items-center gap-2 text-base font-bold text-primary-dark">
            <Scale className="w-4 h-4 text-primary" />
            Mais ferramentas
          </span>
          <ChevronDown className="w-5 h-5 text-gray-400 transition-transform group-open:rotate-180" />
        </summary>

        <div className="px-5 pb-5 space-y-5 border-t border-gray-100 pt-5">
          {/* Links Úteis */}
          <div>
            <h3 className="text-sm font-semibold text-gray-800 mb-3">
              Links úteis
            </h3>
            <div className="space-y-2">
              {usefulLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-primary transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  {link.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
