"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrDateInput } from "@/components/ui/BrDateInput";

/** Exportação simples por filtros gerais — os botões "Exportar Excel" nas listagens usam os filtros já aplicados na tela. */
export default function ExportPanel({ entidade }: { entidade: string }) {
  const [q, setQ] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport() {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, string> = {};
      if (q.trim()) body.q = q.trim();
      if (createdFrom) body.createdFrom = createdFrom;
      if (createdTo) body.createdTo = createdTo;

      const res = await fetch(`/api/painel/dados/${entidade}/exportar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Não foi possível exportar.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${entidade}-exportado.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center gap-2">
        <Download className="h-5 w-5 text-primary" />
        <h2 className="font-semibold text-gray-900">Exportar</h2>
      </div>
      <p className="mt-2 text-sm text-gray-500">
        Exporta os registros para Excel. Para filtros mais específicos, use o
        botão &quot;Exportar Excel&quot; na própria listagem.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar…"
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <BrDateInput
          value={createdFrom}
          onChange={(value) => setCreatedFrom(value)}
          aria-label="Cadastro a partir de"
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <BrDateInput
          value={createdTo}
          onChange={(value) => setCreatedTo(value)}
          aria-label="Cadastro até"
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <Button className="mt-4" onClick={handleExport} loading={busy}>
        <Download className="h-4 w-4" /> Exportar Excel
      </Button>
    </div>
  );
}
