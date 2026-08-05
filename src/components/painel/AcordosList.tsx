"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  HandCoins,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/button";
import type { AgreementListResult } from "@/lib/acordos/types";
import type { AgreementStatus } from "@/lib/acordos/status";
import { formatBRL } from "@/lib/financeiro/labels";
import { downloadExport } from "@/components/painel/dados/download-export";

const STATUS: Record<AgreementStatus, { label: string; className: string }> = {
  previsto: { label: "Previsto", className: "bg-blue-50 text-blue-700" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700" },
  pago: { label: "Pago", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-50 text-red-700" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

export default function AcordosList({ clientId }: { clientId?: number }) {
  const [data, setData] = useState<AgreementListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [selectedClient, setSelectedClient] = useState<ComboboxOption | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
    fetch("/api/painel/advogados")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setUsers(result?.users ?? []))
      .catch(() => setUsers([]));
  }, []);

  const effectiveClientId = clientId ?? selectedClient?.id;
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page) });
    if (q.trim()) value.set("q", q.trim());
    if (status) value.set("status", status);
    if (type) value.set("type", type);
    if (from) value.set("from", from);
    if (to) value.set("to", to);
    if (createdFrom) value.set("createdFrom", createdFrom);
    if (createdTo) value.set("createdTo", createdTo);
    if (responsibleId) value.set("responsibleId", responsibleId);
    if (effectiveClientId) value.set("clientId", String(effectiveClientId));
    return value;
  }, [
    createdFrom,
    createdTo,
    effectiveClientId,
    from,
    page,
    q,
    responsibleId,
    status,
    to,
    type,
  ]);

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (q.trim()) filters.q = q.trim();
      if (type) filters.type = type;
      if (responsibleId) filters.responsibleId = Number(responsibleId);
      if (effectiveClientId) filters.clientId = Number(effectiveClientId);
      if (createdFrom) filters.createdFrom = createdFrom;
      if (createdTo) filters.createdTo = createdTo;
      const errorMsg = await downloadExport("acordos", filters);
      if (errorMsg) alert(errorMsg);
    } finally {
      setExporting(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/painel/acordos?${params}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar");
      setData(result);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao carregar acordos",
      );
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;
  const newHref = effectiveClientId
    ? `/painel/acordos/novo?clienteId=${effectiveClientId}`
    : "/painel/acordos/novo";

  return (
    <div className="space-y-5">
      {!clientId && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Acordos</h1>
            <p className="text-sm text-gray-500">
              Parcelas a receber e a pagar integradas ao Financeiro.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleExport}
              loading={exporting}
            >
              <Download className="h-4 w-4" /> Exportar Excel
            </Button>
            <Link
              href={newHref}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              <Plus className="h-4 w-4" /> Novo acordo
            </Link>
          </div>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "Valores previstos",
              value: data.totals.previsto,
              icon: HandCoins,
              tone: "text-blue-700",
            },
            {
              label: "Pagos",
              value: data.totals.pago,
              icon: CheckCircle2,
              tone: "text-emerald-700",
            },
            {
              label: "Pendentes",
              value: data.totals.pendente,
              icon: Clock3,
              tone: "text-amber-700",
            },
            {
              label: "Atrasados",
              value: data.totals.atrasado,
              icon: AlertTriangle,
              tone: "text-red-700",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-gray-200 bg-white p-4"
            >
              <div
                className={`mb-2 flex items-center gap-2 text-xs font-medium ${card.tone}`}
              >
                <card.icon className="h-4 w-4" /> {card.label}
              </div>
              <p className="text-lg font-bold text-gray-900">
                {formatBRL(card.value)}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-7">
          <label className="relative md:col-span-2 xl:col-span-2">
            <span className="sr-only">Pesquisar</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setPage(1);
              }}
              placeholder="Cliente, empresa, acordo ou processo"
              className={`${inputClass} pl-9`}
            />
          </label>
          {!clientId && (
            <EntityCombobox
              value={selectedClient}
              onChange={(option) => {
                setSelectedClient(option);
                setPage(1);
              }}
              fetchOptions={fetchClientOptions}
              placeholder="Filtrar cliente"
            />
          )}
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Status"
            placeholder="Todos os status"
          >
            {Object.entries(STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </Select>
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            aria-label="Tipo"
            placeholder="Receber e pagar"
          >
            <option value="receita">A receber</option>
            <option value="despesa">A pagar</option>
          </Select>
          <Select
            value={responsibleId}
            onChange={(e) => {
              setResponsibleId(e.target.value);
              setPage(1);
            }}
            aria-label="Responsável"
            placeholder="Todos os responsáveis"
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <input
              aria-label="Vencimento inicial"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
            <input
              aria-label="Vencimento final"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando acordos…
        </div>
      ) : data?.rows.length ? (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  {[
                    "Cliente",
                    "Empresa",
                    "Parcela",
                    "Valor",
                    "Vencimento",
                    "Pagamento",
                    "Tipo",
                    "Status",
                    "Ações",
                  ].map((label) => (
                    <th key={label} className="px-4 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.rows.map((row) => (
                  <tr key={row.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <Link
                        href={`/painel/clientes/${row.clientId}?tab=acordos`}
                        className="hover:text-primary"
                      >
                        {row.clientName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {row.company || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {row.installmentNumber}/{row.installmentTotal}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {formatBRL(row.amount)}
                    </td>
                    <td className="px-4 py-3">{formatDate(row.dueDate)}</td>
                    <td className="px-4 py-3">{formatDate(row.paidAt)}</td>
                    <td className="px-4 py-3">
                      {row.type === "receita" ? "A receber" : "A pagar"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                      >
                        {STATUS[row.status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/acordos/${row.agreementId}`}
                        className="font-medium text-primary-dark hover:underline"
                      >
                        Abrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {data.rows.map((row) => (
              <Link
                key={row.id}
                href={`/painel/acordos/${row.agreementId}`}
                className="block rounded-xl border border-gray-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">
                      {row.clientName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {row.company ||
                        row.processNumber ||
                        "Sem empresa/processo"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                  >
                    {STATUS[row.status].label}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <span>
                    Parcela {row.installmentNumber}/{row.installmentTotal}
                  </span>
                  <strong className="text-right">
                    {formatBRL(row.amount)}
                  </strong>
                  <span className="text-gray-500">
                    Vence em {formatDate(row.dueDate)}
                  </span>
                  <span className="text-right text-gray-500">
                    {row.type === "receita" ? "A receber" : "A pagar"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>
              {data.total} parcelas · página {data.page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
                className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
                className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
                aria-label="Próxima página"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-14 text-center">
          <HandCoins className="mx-auto mb-3 h-8 w-8 text-gray-300" />
          <p className="text-sm text-gray-500">Nenhuma parcela encontrada.</p>
          <Link
            href={newHref}
            className="mt-2 inline-block text-sm font-medium text-primary-dark hover:underline"
          >
            Cadastrar acordo
          </Link>
        </div>
      )}
    </div>
  );
}
