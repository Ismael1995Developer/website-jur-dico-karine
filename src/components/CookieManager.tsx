"use client";

import { useState } from "react";
import { useCookieConsent } from "@/hooks/useCookieConsent";
import Link from "next/link";

export default function CookieManager() {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "CookieManager.tsx:8",
        message: "CookieManager render start",
        data: {},
        timestamp: Date.now(),
        hypothesisId: "B7",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  const { preferences, resetConsent } = useCookieConsent();
  const [showManager, setShowManager] = useState(false);

  const handleResetConsent = () => {
    resetConsent();
    setShowManager(false);
    // Recarregar a página para mostrar o banner novamente
    window.location.reload();
  };

  return (
    <div className="relative">
      <button
        onClick={() => setShowManager(!showManager)}
        className="text-sm text-gray-900 font-semibold transition-colors duration-200 bg-white hover:bg-gray-100 px-3 py-2 rounded-md border border-gray-300 min-h-[44px] flex items-center justify-center shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
        aria-label="Abrir gerenciador de cookies"
        aria-expanded={showManager}
        aria-haspopup="true"
      >
        Gerenciar Cookies
      </button>

      {showManager && (
        <div className="absolute bottom-full right-0 mb-2 w-80 bg-white rounded-lg shadow-xl border-2 border-gray-300 p-5 z-50">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                Configurações de Cookies
              </h3>
              <button
                onClick={() => setShowManager(false)}
                className="text-gray-800 hover:text-gray-900 hover:bg-gray-100 p-1 rounded-full transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Fechar gerenciador de cookies"
              >
                <span className="text-lg font-bold">×</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
                <span className="text-sm font-medium text-gray-900">
                  Analytics:
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-sm font-semibold ${
                    preferences.analytics
                      ? "bg-green-500 text-white"
                      : "bg-red-500 text-white"
                  }`}
                >
                  {preferences.analytics ? "Ativo" : "Inativo"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
                <span className="text-sm font-medium text-gray-900">
                  Marketing:
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-sm font-semibold ${
                    preferences.marketing
                      ? "bg-green-500 text-white"
                      : "bg-red-500 text-white"
                  }`}
                >
                  {preferences.marketing ? "Ativo" : "Inativo"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
                <span className="text-sm font-medium text-gray-900">
                  Funcionais:
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-sm font-semibold ${
                    preferences.functional
                      ? "bg-green-500 text-white"
                      : "bg-red-500 text-white"
                  }`}
                >
                  {preferences.functional ? "Ativo" : "Inativo"}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t-2 border-gray-300 space-y-3">
              <Link
                href="/politicas/cookie"
                className="block text-sm text-blue-800 underline hover:text-blue-900 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-900"
              >
                Política de Cookies
              </Link>
              <button
                onClick={handleResetConsent}
                className="text-sm text-gray-800 underline hover:text-gray-900 font-semibold min-h-[44px] flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-dark"
                aria-label="Alterar preferências de cookies"
              >
                Alterar Preferências
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
