"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    // #region agent log
    try {
      fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: "global-error.tsx:10",
          message: "GlobalError boundary triggered",
          data: {
            message: error?.message,
            digest: error?.digest ?? null,
            stack: error?.stack ?? null,
          },
          timestamp: Date.now(),
          hypothesisId: "B11",
        }),
      }).catch(() => {});
    } catch {}
    // #endregion
  }, [error]);

  return (
    <html lang="pt-BR">
      <body>
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
          <div className="max-w-xl w-full bg-white rounded-lg shadow-lg p-6 text-center">
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              Erro inesperado
            </h1>
            <p className="text-sm text-gray-600">
              Ocorreu um erro durante o carregamento. Recarregue a página.
            </p>
          </div>
        </div>
      </body>
    </html>
  );
}
