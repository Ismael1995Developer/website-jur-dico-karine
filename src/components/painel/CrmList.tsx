"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Search, Bot, ChevronLeft, ChevronRight } from "lucide-react";
import { FilterSelect } from "@/components/ui/Select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatDateTimeBR } from "@/lib/datas";
import {
  readPreferredArea,
  savePreferredArea,
} from "@/lib/acoes/pipeline-preference";

/** Áreas do seletor (mesmo slug de Ações/Processos). */
const CRM_AREAS: Array<[string, string]> = [
  ["trabalhista", "Trabalhista"],
  ["previdenciario", "Previdenciário"],
  ["familia", "Família"],
  ["civil", "Cível"],
  ["criminal", "Criminal"],
  ["empresarial", "Empresarial"],
];

interface LeadRow {
  id: number;
  trackingCode: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  temperature: "cold" | "warm" | "hot";
  score: number;
  status: string;
  inferredArea: string | null;
  declaredArea: string | null;
  intent: string | null;
  isBot: boolean;
  totalVisits: number;
  lastSeenAt: string;
  createdAt: string;
}

interface ApiResp {
  total: number;
  page: number;
  pageSize: number;
  stats: { cold: number; warm: number; hot: number };
  leads: LeadRow[];
}

const TEMP_LABEL: Record<string, string> = {
  cold: "Frio",
  warm: "Morno",
  hot: "Quente",
};

const TEMP_CLASS: Record<string, string> = {
  cold: "bg-sky-100 text-sky-700",
  warm: "bg-amber-100 text-amber-700",
  hot: "bg-red-100 text-red-700",
};

const STATUS_LABEL: Record<string, string> = {
  NOVO: "Novo",
  EM_CONTATO: "Em contato",
  QUALIFICADO: "Qualificado",
  GANHO: "Ganho",
  PERDIDO: "Perdido",
};

export default function CrmList() {
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [temperature, setTemperature] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [includeBots, setIncludeBots] = useState(false);
  const [page, setPage] = useState(1);
  const [area, setArea] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialTemperature = params.get("temperature");
    const initialStatus = params.get("status");
    if (["cold", "warm", "hot"].includes(initialTemperature ?? "")) {
      setTemperature(initialTemperature!);
    }
    if (Object.hasOwn(STATUS_LABEL, initialStatus ?? "")) {
      setStatus(initialStatus!);
    }
    // Área lembrada entre Ações, Processos e CRM (?area na URL tem prioridade).
    const initialArea = params.get("area") ?? readPreferredArea() ?? "";
    if (CRM_AREAS.some(([slug]) => slug === initialArea)) setArea(initialArea);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (temperature) params.set("temperature", temperature);
      if (status) params.set("status", status);
      if (area) params.set("areaSlug", area);
      if (q.trim()) params.set("q", q.trim());
      if (includeBots) params.set("includeBots", "true");
      params.set("page", String(page));

      const res = await fetch(`/api/painel/crm?${params.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [temperature, status, area, q, includeBots, page]);

  // Debounce de busca + recarregamento ao mudar filtros.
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
        {data && (
          <div className="flex items-center gap-2 text-sm">
            <span className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 font-medium">
              Frios {data.stats.cold}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 font-medium">
              Mornos {data.stats.warm}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 font-medium flex items-center gap-1">
              <Flame className="w-4 h-4" /> Quentes {data.stats.hot}
            </span>
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel="Temperatura do lead"
          value={temperature}
          onChange={(value) => {
            setTemperature(value);
            setPage(1);
          }}
          options={[
            { value: "", label: "Todos" },
            { value: "hot", label: "Quentes", count: data?.stats.hot },
            { value: "warm", label: "Mornos", count: data?.stats.warm },
            { value: "cold", label: "Frios", count: data?.stats.cold },
          ]}
        />

        <FilterSelect
          aria-label="Área do lead"
          placeholder="Todas as áreas"
          value={area}
          onChange={(e) => {
            setArea(e.target.value);
            if (e.target.value) savePreferredArea(e.target.value);
            setPage(1);
          }}
        >
          {CRM_AREAS.map(([slug, label]) => (
            <option key={slug} value={slug}>
              {label}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          aria-label="Status do lead"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          {Object.entries(STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </FilterSelect>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nome, e-mail, telefone ou código…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={includeBots}
            onChange={(e) => {
              setIncludeBots(e.target.checked);
              setPage(1);
            }}
          />
          <Bot className="w-4 h-4" /> Incluir bots
        </label>
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Lead</th>
                <th className="px-4 py-3 font-medium">Temperatura</th>
                <th className="px-4 py-3 font-medium">Score</th>
                <th className="px-4 py-3 font-medium">Área</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Última visita</th>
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
              {!loading && data?.leads.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum lead encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/crm/${lead.id}`}
                        className="font-medium text-primary-dark hover:underline"
                      >
                        {lead.name || "Visitante anônimo"}
                      </Link>
                      <div className="text-gray-400 text-xs">
                        {lead.email ||
                          lead.phone ||
                          lead.trackingCode.slice(0, 8)}
                        {lead.isBot && (
                          <span className="ml-2 text-amber-600">· bot</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${TEMP_CLASS[lead.temperature]}`}
                      >
                        {TEMP_LABEL[lead.temperature]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{lead.score}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {lead.declaredArea || lead.inferredArea || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {STATUS_LABEL[lead.status] || lead.status}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDateTimeBR(lead.lastSeenAt)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-500">
            <span>
              {data.total} leads · página {data.page} de {totalPages}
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
