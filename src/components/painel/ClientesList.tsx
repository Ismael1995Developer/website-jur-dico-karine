"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  UserSquare2,
  Building2,
  Plus,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { formatCpfCnpj } from "@/lib/clientes/cpf-cnpj";
import type { ClientDTO, ClientListResult } from "@/lib/clientes/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import { downloadExport } from "@/components/painel/dados/download-export";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { dateStyle: "short" });
}

function clientDoc(c: ClientDTO): string {
  const doc = c.type === "PJ" ? c.cnpj : c.cpf;
  return doc ? formatCpfCnpj(doc) : "—";
}

function clientContact(c: ClientDTO): string {
  return c.email || c.phone || c.cellphone || c.whatsapp || "—";
}

export default function ClientesList() {
  const [data, setData] = useState<ClientListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (type) filters.type = type;
      if (statusFilter) filters.status = statusFilter;
      if (q.trim()) filters.q = q.trim();
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const error = await downloadExport("clientes", filters);
      if (error) alert(error);
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialType = params.get("type");
    const initialStatus = params.get("status");
    if (initialType === "PF" || initialType === "PJ") setType(initialType);
    if (initialStatus === "active" || initialStatus === "inactive") {
      setStatusFilter(initialStatus);
    }
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      if (statusFilter) params.set("status", statusFilter);
      if (q.trim()) params.set("q", q.trim());
      if (createdFrom) params.set("createdFrom", createdFrom);
      if (createdTo) params.set("createdTo", createdTo);
      params.set("page", String(page));

      const res = await fetch(`/api/painel/clientes?${params.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [type, statusFilter, q, createdFrom, createdTo, page]);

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
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Clientes</h1>
          <p className="text-sm text-gray-500">
            Cadastro de clientes do escritório — pessoas físicas e jurídicas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            loading={exporting}
          >
            <Download className="w-4 h-4" /> Exportar Excel
          </Button>
          <Button asChild>
            <Link href="/painel/clientes/novo">
              <Plus className="w-4 h-4" /> Novo cliente
            </Link>
          </Button>
        </div>
      </div>

      {/* Estatísticas */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total" value={data.stats.total} />
          <StatCard label="Pessoa Física" value={data.stats.pf} />
          <StatCard label="Pessoa Jurídica" value={data.stats.pj} />
          <StatCard label="Inativos" value={data.stats.inactive} muted />
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          aria-label="Tipo de cliente"
          placeholder="Todos os tipos"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="PF">Pessoa Física</option>
          <option value="PJ">Pessoa Jurídica</option>
        </FilterSelect>

        <FilterSelect
          aria-label="Status do cliente"
          placeholder="Ativos e inativos"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="active">Somente ativos</option>
          <option value="inactive">Somente inativos</option>
        </FilterSelect>

        <input
          type="date"
          aria-label="Cadastro a partir de"
          value={createdFrom}
          onChange={(event) => {
            setCreatedFrom(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <input
          type="date"
          aria-label="Cadastro até"
          value={createdTo}
          onChange={(event) => {
            setCreatedTo(event.target.value);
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
            placeholder="Buscar por nome, e-mail, CPF/CNPJ ou telefone…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Documento</th>
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Cadastro</th>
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
              {!loading && data?.clients.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum cliente encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.clients.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/clientes/${c.id}`}
                        className="font-medium text-primary-dark hover:underline"
                      >
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{clientDoc(c)}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {clientContact(c)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-gray-600">
                        {c.type === "PJ" ? (
                          <Building2 className="w-4 h-4" />
                        ) : (
                          <UserSquare2 className="w-4 h-4" />
                        )}
                        {c.type === "PJ" ? "Jurídica" : "Física"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {c.isActive ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                          Ativo
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                          Inativo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {formatDate(c.createdAt)}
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
              {data.total} clientes · página {data.page} de {totalPages}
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
