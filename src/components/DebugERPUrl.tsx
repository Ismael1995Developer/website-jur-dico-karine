"use client";

import { useEffect, useState } from "react";

export default function DebugERPUrl() {
  const [erpUrl, setErpUrl] = useState<string>("");

  useEffect(() => {
    const url =
      process.env.NEXT_PUBLIC_ERP_FRONTEND_URL ||
      "https://erp-juridico.vercel.app";
    setErpUrl(url);
  }, []);

  // Só mostrar em desenvolvimento
  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-2 rounded-lg shadow-lg text-sm z-50">
      <strong>Debug ERP URL:</strong>
      <br />
      {erpUrl}
    </div>
  );
}
