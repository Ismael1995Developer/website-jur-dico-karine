"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { formatCnj } from "@/lib/processos/cnj";
import {
  AREA_LABELS,
  PROCESS_STATUS_LABELS,
  PROCESS_STATUS_CLASS,
  PRIORITY_LABELS,
  PRIORITY_CLASS,
} from "@/lib/processos/labels";
import {
  PROCESS_AREAS,
  PROCESS_STATUSES,
  type ProcessListResult,
} from "@/lib/processos/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import { useSystemOptions } from "@/hooks/useSystemOptions";
import {
  readPreferredArea,
  savePreferredArea,
} from "@/lib/acoes/pipeline-preference";
import { downloadExport } from "@/components/painel/dados/download-export";
import { BrDateInput } from "@/components/ui/BrDateInput";

export default function ProcessosList() {
  const [data, setData] = useState<ProcessListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [area, setArea] = useState("");
  // Áreas configuráveis (Configurações), com as internas como fallback.
  const areaOptions = useSystemOptions(
    "area",
    PROCESS_AREAS.map((value) => ({
      value,
      label: AREA_LABELS[value] ?? value,
    })),
  );
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (area) filters.area = area;
      if (status) filters.status = status;
      if (q.trim()) filters.q = q.trim();
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const error = await downloadExport("processos", filters);
      if (error) alert(error);
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // ?area da URL tem prioridade; senão, a área lembrada no painel.
    const initialArea = params.get("area") ?? readPreferredArea();
    const initialStatus = params.get("status");
    if (initialArea) setArea(initialArea);
    if (
      initialStatus &&
      PROCESS_STATUSES.some((item) => item === initialStatus)
    ) {
      setStatus(initialStatus);
    }
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (area) params.set("area", area);
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      if (createdFrom) params.set("createdFrom", createdFrom);
      if (createdTo) params.set("createdTo", createdTo);
      params.set("page", String(page));

      const res = await fetch(`/api/painel/processos?${params.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [area, status, q, createdFrom, createdTo, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            loading={exporting}
          >
            <Download className="w-4 h-4" /> Exportar Excel
          </Button>
          <Button asChild>
            <Link href="/painel/processos/novo">
              <Plus className="w-4 h-4" /> Novo processo
            </Link>
          </Button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total" value={data.stats.total} />
          <StatCard label="Em andamento" value={data.stats.emAndamento} />
          <StatCard label="Arquivados" value={data.stats.arquivado} muted />
          <StatCard label="Finalizados" value={data.stats.finalizado} muted />
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          aria-label="Área do processo"
          placeholder="Todas as áreas"
          value={area}
          onChange={(e) => {
            setArea(e.target.value);
            if (e.target.value) savePreferredArea(e.target.value);
            setPage(1);
          }}
        >
          {areaOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          aria-label="Status do processo"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          {PROCESS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PROCESS_STATUS_LABELS[s]}
            </option>
          ))}
        </FilterSelect>

        <BrDateInput
          aria-label="Cadastro a partir de"
          value={createdFrom}
          onChange={(value) => {
            setCreatedFrom(value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <BrDateInput
          aria-label="Cadastro até"
          value={createdTo}
          onChange={(value) => {
            setCreatedTo(value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por número, cliente ou parte contrária…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Processo</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Área</th>
                <th className="px-4 py-3 font-medium">Responsável</th>
                <th className="px-4 py-3 font-medium">Prioridade</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Carregando…
                  </td>
                </tr>
              )}
              {!loading && data?.processes.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum processo encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.processes.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/processos/${p.id}`}
                        className={
                          p.processNumber
                            ? "font-medium text-primary-dark hover:underline"
                            : "font-medium text-rose-600 hover:underline"
                        }
                      >
                        {p.processNumber
                          ? formatCnj(p.processNumber)
                          : "Aguardando protocolo"}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {p.clientName || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {AREA_LABELS[p.area] || p.area}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {p.responsibleLawyerName || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${PRIORITY_CLASS[p.priority] || "text-gray-600"}`}
                      >
                        {PRIORITY_LABELS[p.priority] || p.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${PROCESS_STATUS_CLASS[p.status] || "bg-gray-100 text-gray-600"}`}
                      >
                        {PROCESS_STATUS_LABELS[p.status] || p.status}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-500">
            <span>
              {data.total} processos · página {data.page} de {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  muted,
}: {
  label: string;
  value: number;
  muted?: boolean;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
        {label}
      </p>
      <p
        className={`text-2xl font-bold ${muted ? "text-gray-400" : "text-gray-900"}`}
      >
        {value}
      </p>
    </div>
  );
}
