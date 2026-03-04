"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

interface CookiePreferences {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  functional: boolean;
}

export default function CookieBanner() {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "CookieBanner.tsx:14",
        message: "CookieBanner render start",
        data: {},
        timestamp: Date.now(),
        hypothesisId: "B8",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  const [showBanner, setShowBanner] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<CookiePreferences>({
    necessary: true, // Sempre true, não pode ser desabilitado
    analytics: false,
    marketing: false,
    functional: false,
  });

  const loadScripts = useCallback((prefs: CookiePreferences) => {
    // Google Analytics é carregado pelo componente GoogleAnalytics
    // que respeita automaticamente as preferências de consentimento
    if (prefs.marketing) {
      loadMarketingScripts();
    }
    if (prefs.functional) {
      loadFunctionalScripts();
    }
  }, []);

  useEffect(() => {
    // Verificar se o usuário já deu consentimento
    if (typeof window !== "undefined") {
      // Pequeno delay para garantir que o DOM está pronto
      const checkConsent = () => {
        const consent = localStorage.getItem("cookie-consent");
        if (!consent) {
          setShowBanner(true);
        } else {
          try {
            const savedPreferences = JSON.parse(consent);
            setPreferences(savedPreferences);
            // Carregar scripts baseado no consentimento
            loadScripts(savedPreferences);
          } catch (error) {
            // Se houver erro ao parsear, mostrar banner novamente
            console.error("Erro ao carregar preferências de cookies:", error);
            setShowBanner(true);
          }
        }
      };

      // Aguardar um pouco para garantir que o componente está montado
      const timer = setTimeout(checkConsent, 100);
      return () => clearTimeout(timer);
    }
  }, [loadScripts]);

  const loadMarketingScripts = () => {
    // Carregar scripts de marketing (Facebook Pixel, etc.)
    // Removido console.log - não necessário em produção
  };

  const loadFunctionalScripts = () => {
    // Carregar scripts funcionais
    // Removido console.log - não necessário em produção
  };

  const handleAcceptAll = () => {
    const allAccepted = {
      necessary: true,
      analytics: true,
      marketing: true,
      functional: true,
    };
    setPreferences(allAccepted);
    if (typeof window !== "undefined") {
      localStorage.setItem("cookie-consent", JSON.stringify(allAccepted));
    }
    setShowBanner(false);
    loadScripts(allAccepted);
  };

  const handleRejectAll = () => {
    const onlyNecessary = {
      necessary: true,
      analytics: false,
      marketing: false,
      functional: false,
    };
    setPreferences(onlyNecessary);
    if (typeof window !== "undefined") {
      localStorage.setItem("cookie-consent", JSON.stringify(onlyNecessary));
    }
    setShowBanner(false);
    loadScripts(onlyNecessary);
  };

  const handleSavePreferences = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("cookie-consent", JSON.stringify(preferences));
    }
    setShowBanner(false);
    setShowPreferences(false);
    loadScripts(preferences);
  };

  const handlePreferenceChange = (key: keyof CookiePreferences) => {
    if (key === "necessary") return; // Não pode ser alterado
    setPreferences((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  if (!showBanner) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 shadow-2xl"
        role="dialog"
        aria-label="Configuração de Cookies"
        aria-modal="false"
      >
        <div className="max-w-7xl mx-auto p-4 sm:p-6">
          {!showPreferences ? (
            // Banner principal
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  🍪 Uso de Cookies
                </h3>
                <p className="text-sm text-gray-700 leading-relaxed">
                  Utilizamos cookies para melhorar sua experiência, analisar o
                  tráfego do site e personalizar conteúdo. Ao continuar
                  navegando, você concorda com nossa{" "}
                  <Link
                    href="/politicas/cookie"
                    className="text-primary-dark underline font-semibold hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
                  >
                    Política de Cookies
                  </Link>
                  .
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                <button
                  onClick={() => setShowPreferences(true)}
                  className="px-4 py-2 text-sm text-gray-800 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
                  aria-label="Personalizar configurações de cookies"
                >
                  Personalizar
                </button>
                <button
                  onClick={handleRejectAll}
                  className="px-4 py-2 text-sm text-gray-800 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
                  aria-label="Rejeitar todos os cookies não essenciais"
                >
                  Rejeitar Todos
                </button>
                <button
                  onClick={handleAcceptAll}
                  className="px-4 py-2 text-sm text-white bg-primary rounded-lg hover:bg-primary-dark transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Aceitar todos os tipos de cookies"
                >
                  Aceitar Todos
                </button>
              </div>
            </div>
          ) : (
            // Painel de preferências
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">
                  Configurações de Cookies
                </h3>
                <button
                  onClick={() => setShowPreferences(false)}
                  className="text-gray-500 hover:text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark rounded"
                  aria-label="Fechar configurações de cookies"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                {/* Cookies Necessários */}
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <h4 className="font-medium text-gray-900">
                      Cookies Necessários
                    </h4>
                    <p className="text-sm text-gray-600">
                      Essenciais para o funcionamento básico do site
                    </p>
                  </div>
                  <div className="flex items-center">
                    <div className="w-10 h-6 bg-primary rounded-full flex items-center justify-end px-1">
                      <div className="w-4 h-4 bg-white rounded-full"></div>
                    </div>
                    <span className="ml-2 text-sm text-gray-500">
                      Sempre ativo
                    </span>
                  </div>
                </div>

                {/* Cookies de Analytics */}
                <div className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                  <div>
                    <h4 className="font-medium text-gray-900">
                      Cookies de Analytics
                    </h4>
                    <p className="text-sm text-gray-600">
                      Ajudam a entender como os visitantes interagem com o site
                    </p>
                  </div>
                  <button
                    onClick={() => handlePreferenceChange("analytics")}
                    className={`w-10 h-6 rounded-full flex items-center px-1 transition-colors duration-200 ${
                      preferences.analytics ? "bg-primary" : "bg-gray-300"
                    } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark`}
                    aria-label={`${preferences.analytics ? "Desabilitar" : "Habilitar"} cookies de analytics`}
                    aria-pressed={preferences.analytics}
                  >
                    <div
                      className={`w-4 h-4 bg-white rounded-full transition-transform duration-200 ${
                        preferences.analytics
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    ></div>
                  </button>
                </div>

                {/* Cookies de Marketing */}
                <div className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                  <div>
                    <h4 className="font-medium text-gray-900">
                      Cookies de Marketing
                    </h4>
                    <p className="text-sm text-gray-600">
                      Usados para exibir anúncios relevantes e medir campanhas
                    </p>
                  </div>
                  <button
                    onClick={() => handlePreferenceChange("marketing")}
                    className={`w-10 h-6 rounded-full flex items-center px-1 transition-colors duration-200 ${
                      preferences.marketing ? "bg-primary" : "bg-gray-300"
                    } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark`}
                    aria-label={`${preferences.marketing ? "Desabilitar" : "Habilitar"} cookies de marketing`}
                    aria-pressed={preferences.marketing}
                  >
                    <div
                      className={`w-4 h-4 bg-white rounded-full transition-transform duration-200 ${
                        preferences.marketing
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    ></div>
                  </button>
                </div>

                {/* Cookies Funcionais */}
                <div className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                  <div>
                    <h4 className="font-medium text-gray-900">
                      Cookies Funcionais
                    </h4>
                    <p className="text-sm text-gray-600">
                      Permitem funcionalidades aprimoradas e personalização
                    </p>
                  </div>
                  <button
                    onClick={() => handlePreferenceChange("functional")}
                    className={`w-10 h-6 rounded-full flex items-center px-1 transition-colors duration-200 ${
                      preferences.functional ? "bg-primary" : "bg-gray-300"
                    } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark`}
                    aria-label={`${preferences.functional ? "Desabilitar" : "Habilitar"} cookies funcionais`}
                    aria-pressed={preferences.functional}
                  >
                    <div
                      className={`w-4 h-4 bg-white rounded-full transition-transform duration-200 ${
                        preferences.functional
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    ></div>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={handleRejectAll}
                  className="px-6 py-2 text-sm text-gray-800 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
                  aria-label="Rejeitar todos os cookies não essenciais"
                >
                  Rejeitar Todos
                </button>
                <button
                  onClick={handleAcceptAll}
                  className="px-6 py-2 text-sm text-white bg-gray-700 rounded-lg hover:bg-gray-800 transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Aceitar todos os tipos de cookies"
                >
                  Aceitar Todos
                </button>
                <button
                  onClick={handleSavePreferences}
                  className="px-6 py-2 text-sm text-white bg-primary rounded-lg hover:bg-primary-dark transition-colors duration-200 min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Salvar configurações de cookies selecionadas"
                >
                  Salvar Preferências
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
