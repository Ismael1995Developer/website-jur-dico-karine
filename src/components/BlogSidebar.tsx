"use client";

import { useState } from "react";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";

export default function BlogSidebar() {
  const { trackNewsletter, updateUserData } = useBehaviorTracking();
  const [newsletterData, setNewsletterData] = useState({
    nome: "",
    email: "",
    autorizacao: false,
  });

  const [consultaData, setConsultaData] = useState({
    processo: "",
    cnj: "",
    stf: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Simular envio do formulário
    await new Promise((resolve) => setTimeout(resolve, 2000));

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

  const handleConsultaChange = (field: string, value: string) => {
    setConsultaData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleJusbrasilConsulta = () => {
    if (consultaData.processo.trim()) {
      const query = encodeURIComponent(consultaData.processo);
      window.open(`https://www.jusbrasil.com.br/busca?q=${query}`, "_blank");
    }
  };

  const handleCNJConsulta = () => {
    if (consultaData.cnj.trim()) {
      // const query = encodeURIComponent(consultaData.cnj);
      window.open(`https://www.cnj.jus.br/transparencia/`, "_blank");
    }
  };

  const handleSTFConsulta = () => {
    if (consultaData.stf.trim()) {
      const query = encodeURIComponent(consultaData.stf);
      window.open(
        `https://jurisprudencia.stf.jus.br/pages/search?base=acordaos&sinonimo=true&plural=true&page=1&p=1&q=${query}`,
        "_blank",
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Newsletter Section */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          Orientações Legais E Novidades Do Escritório
        </h2>
        <form onSubmit={handleNewsletterSubmit} className="space-y-4">
          <div>
            <label htmlFor="newsletter-nome" className="sr-only">
              Nome completo
            </label>
            <input
              id="newsletter-nome"
              type="text"
              placeholder="Digite seu nome completo"
              value={newsletterData.nome}
              onChange={(e) =>
                setNewsletterData((prev) => ({ ...prev, nome: e.target.value }))
              }
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              required
              aria-label="Digite seu nome completo"
            />
          </div>
          <div>
            <label htmlFor="newsletter-email" className="sr-only">
              E-mail
            </label>
            <input
              id="newsletter-email"
              type="email"
              placeholder="Digite seu E-mail"
              value={newsletterData.email}
              onChange={(e) =>
                setNewsletterData((prev) => ({
                  ...prev,
                  email: e.target.value,
                }))
              }
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              required
              aria-label="Digite seu e-mail"
            />
          </div>
          <div className="flex items-start">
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
              className="mt-1 mr-3"
              required
            />
            <label htmlFor="autorizacao" className="text-sm text-gray-600">
              Autorizo o uso dos meus dados. E-mail e nome para o envio de
              conteúdos, novidades e orientações jurídicas, conforme a Lei Geral
              de Proteção de Dados (LGPD).
            </label>
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50"
            aria-label={
              isSubmitting
                ? "Enviando formulário de newsletter"
                : "Enviar formulário de newsletter"
            }
          >
            {isSubmitting ? "Enviando..." : "Enviar"}
          </button>
        </form>
      </div>

      {/* Jusbrasil Section */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          CONSULTE SEU PROCESSO NO JUSBRASIL
        </h2>
        <div className="space-y-4">
          <label htmlFor="jusbrasil-processo" className="sr-only">
            Número do processo ou nome
          </label>
          <input
            id="jusbrasil-processo"
            type="text"
            placeholder="Digite número do processo ou nome..."
            value={consultaData.processo}
            onChange={(e) => handleConsultaChange("processo", e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
            aria-label="Digite número do processo ou nome para consulta no Jusbrasil"
          />
          <button
            onClick={handleJusbrasilConsulta}
            className="w-full bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200"
            aria-label="Consultar processo no Jusbrasil"
          >
            Consultar No Jusbrasil
          </button>
        </div>
      </div>

      {/* CNJ Section */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          CONSULTA PÚBLICA - CNJ / PORTAL DA TRANSPARÊNCIA
        </h2>
        <div className="space-y-4">
          <label htmlFor="cnj-consulta" className="sr-only">
            Consulta CNJ
          </label>
          <input
            id="cnj-consulta"
            type="text"
            placeholder="Digite o que deseja consultar..."
            value={consultaData.cnj}
            onChange={(e) => handleConsultaChange("cnj", e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
            aria-label="Digite o que deseja consultar no CNJ"
          />
          <button
            onClick={handleCNJConsulta}
            className="w-full bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200"
            aria-label="Consultar no CNJ"
          >
            Consultar No CNJ
          </button>
        </div>
      </div>

      {/* STF/STJ Section */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          CONSULTE JURISPRUDÊNCIA NO STF E STJ
        </h2>
        <div className="space-y-4">
          <label htmlFor="stf-consulta" className="sr-only">
            Busca STF/STJ
          </label>
          <input
            id="stf-consulta"
            type="text"
            placeholder="Buscar no STF (ex: alimentos, guarda...)"
            value={consultaData.stf}
            onChange={(e) => handleConsultaChange("stf", e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
            aria-label="Buscar jurisprudência no STF e STJ"
          />
          <button
            onClick={handleSTFConsulta}
            className="w-full bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200"
            aria-label="Consultar jurisprudência no STF"
          >
            Consultar No STF
          </button>
        </div>
      </div>

      {/* Gerador de Procuração Simples */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          Gerador de Procuração Simples
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Gere uma procuração simples para representação em processos
          administrativos.
        </p>
        <button
          onClick={() => alert("Funcionalidade em desenvolvimento")}
          className="w-full bg-secondary text-primary-dark px-6 py-3 rounded-lg font-semibold hover:bg-secondary-dark transition-colors duration-200"
          aria-label="Gerador de procuração em desenvolvimento"
        >
          Gerar Procuração
        </button>
      </div>

      {/* Acesso interno (posicionado após ferramentas) */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-3">
          Blog Oficial do Escritório
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Acesse o painel de gestão
        </p>
        <a
          href="/login"
          className="block w-full text-center bg-primary text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-dark transition-colors duration-200"
        >
          Login Blog
        </a>
      </div>

      {/* Links Úteis */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-primary-dark mb-4">
          Links Úteis
        </h2>
        <div className="space-y-3">
          <a
            href="https://www.jusbrasil.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-primary hover:text-primary-dark underline hover:no-underline transition-colors duration-200"
          >
            • Jusbrasil
          </a>
          <a
            href="https://www.cnj.jus.br"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-primary hover:text-primary-dark underline hover:no-underline transition-colors duration-200"
          >
            • Conselho Nacional de Justiça
          </a>
          <a
            href="https://www.stf.jus.br"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-primary hover:text-primary-dark underline hover:no-underline transition-colors duration-200"
          >
            • Supremo Tribunal Federal
          </a>
          <a
            href="https://www.stj.jus.br"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-primary hover:text-primary-dark underline hover:no-underline transition-colors duration-200"
          >
            • Superior Tribunal de Justiça
          </a>
          <a
            href="https://www.tst.jus.br"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-primary hover:text-primary-dark underline hover:no-underline transition-colors duration-200"
          >
            • Tribunal Superior do Trabalho
          </a>
        </div>
      </div>
    </div>
  );
}
