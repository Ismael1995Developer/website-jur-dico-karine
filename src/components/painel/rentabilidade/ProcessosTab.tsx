"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatCnj } from "@/lib/processos/cnj";
import { AREA_LABELS, PROCESS_STATUS_LABELS } from "@/lib/processos/labels";
import type { ProcessProfitabilityRow } from "@/lib/rentabilidade/types";
import { apiErrorMessage, formatPercentOrNA } from "./format";
import ProcessoDrillDown from "./ProcessoDrillDown";

export default function ProcessosTab({ query }: { query: string }) {
  const [rows, setRows] = useState<ProcessProfitabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [openProcessId, setOpenProcessId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/painel/rentabilidade/processos?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setRows(data?.processes ?? []);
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
        `/api/painel/rentabilidade/exportar/processos?${query}`,
      );
      if (!res.ok) {
        alert(await apiErrorMessage(res, "Não foi possível exportar."));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "rentabilidade-processos.xlsx";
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
                  "Processo",
                  "Cliente",
                  "Área",
                  "Responsável",
                  "Receita",
                  "Honorários",
                  "Sucumbência",
                  "Despesas",
                  "Resultado",
                  "Margem",
                  "Status",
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
                    colSpan={11}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum processo com atividade financeira neste período.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.processId} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => setOpenProcessId(row.processId)}
                        className={`text-left hover:underline ${
                          row.processNumber
                            ? "text-primary-dark"
                            : "text-rose-600"
                        }`}
                      >
                        {row.processNumber
                          ? formatCnj(row.processNumber)
                          : "Aguardando protocolo"}
                      </button>
                    </td>
                    <td className="px-4 py-3">{row.clientName}</td>
                    <td className="px-4 py-3">
                      {AREA_LABELS[row.area] ?? row.area}
                    </td>
                    <td className="px-4 py-3">{row.responsibleName ?? "—"}</td>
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
                      {formatPercentOrNA(row.margem)}
                    </td>
                    <td className="px-4 py-3">
                      {PROCESS_STATUS_LABELS[row.status] ?? row.status}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openProcessId && (
        <ProcessoDrillDown
          processId={openProcessId}
          query={query}
          onClose={() => setOpenProcessId(null)}
        />
      )}
    </div>
  );
}
