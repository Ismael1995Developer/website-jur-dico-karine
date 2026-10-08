"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/financeiro/labels";
import { marketingChannelLabel } from "@/lib/marketing/channels";
import type { ClientProfitabilityRow } from "@/lib/rentabilidade/types";
import { SEM_DADOS, apiErrorMessage, formatBRLOrNA } from "./format";
import ClienteDrillDown from "./ClienteDrillDown";
import { formatDateBR } from "@/lib/datas";

export default function ClientesTab({ query }: { query: string }) {
  const [rows, setRows] = useState<ClientProfitabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [openClientId, setOpenClientId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/painel/rentabilidade/clientes?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setRows(data?.clients ?? []);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  async function handleExport() {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/painel/rentabilidade/exportar/clientes?${query}`,
      );
      if (!res.ok) {
        alert(await apiErrorMessage(res, "Não foi possível exportar."));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "rentabilidade-clientes.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          variant="secondary"
          size="sm"
          onClick={handleExport}
          loading={exporting}
        >
          <Download className="h-4 w-4" /> Exportar Excel
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-[1000px] w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                {[
                  "Cliente",
                  "Contratos",
                  "Processos",
                  "Receita",
                  "Honorários",
                  "Sucumbência",
                  "Despesas",
                  "Resultado",
                  "Ticket",
                  "LTVA",
                  "Origem",
                  "Última receita",
                ].map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={12}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum cliente com atividade financeira neste período.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.clientId} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => setOpenClientId(row.clientId)}
                        className="text-left text-primary-dark hover:underline"
                      >
                        {row.clientName}
                      </button>
                    </td>
                    <td className="px-4 py-3">{row.contracts}</td>
                    <td className="px-4 py-3">{row.processes}</td>
                    <td className="px-4 py-3 font-medium text-emerald-700">
                      {formatBRL(row.receita)}
                    </td>
                    <td className="px-4 py-3 text-blue-700">
                      {formatBRL(row.honorarios)}
                    </td>
                    <td className="px-4 py-3 text-violet-700">
                      {formatBRL(row.sucumbencia)}
                    </td>
                    <td className="px-4 py-3">{formatBRL(row.despesas)}</td>
                    <td
                      className={`px-4 py-3 font-medium ${row.resultado >= 0 ? "text-emerald-700" : "text-danger"}`}
                    >
                      {formatBRL(row.resultado)}
                    </td>
                    <td className="px-4 py-3">
                      {formatBRLOrNA(row.ticketMedio)}
                    </td>
                    <td className="px-4 py-3">
                      {row.ltva > 0 ? formatBRL(row.ltva) : SEM_DADOS}
                    </td>
                    <td className="px-4 py-3">
                      {row.origem ? marketingChannelLabel(row.origem) : "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDateBR(row.ultimaReceitaEm)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openClientId && (
        <ClienteDrillDown
          clientId={openClientId}
          query={query}
          onClose={() => setOpenClientId(null)}
        />
      )}
    </div>
  );
}
