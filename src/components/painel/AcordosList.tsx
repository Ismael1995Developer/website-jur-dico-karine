"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FilterX,
  HandCoins,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/button";
import type {
  AgreementDTO,
  AgreementListResult,
  AgreementTotals,
} from "@/lib/acordos/types";
import type {
  AgreementAggregateStatus,
  AgreementStatus,
} from "@/lib/acordos/status";
import type { AgreementSortKey } from "@/lib/acordos/validation";
import { formatBRL } from "@/lib/financeiro/labels";
import { downloadExport } from "@/components/painel/dados/download-export";
import { dateKeyInSaoPaulo } from "@/lib/dashboard/date";
import { cn } from "@/lib/utils";

const STATUS: Record<
  AgreementAggregateStatus,
  { label: string; className: string }
> = {
  pendente: { label: "Pendente", className: "bg-blue-50 text-blue-700" },
  em_andamento: {
    label: "Em andamento",
    className: "bg-amber-50 text-amber-700",
  },
  quitado: { label: "Quitado", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-100 text-red-800" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

/** Status de UMA parcela (dentro do painel expandido) — não confundir com
 * `STATUS` acima, que é o status agregado do acordo inteiro. */
const INSTALLMENT_STATUS: Record<
  AgreementStatus,
  { label: string; className: string }
> = {
  previsto: { label: "Previsto", className: "bg-blue-50 text-blue-700" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700" },
  pago: { label: "Pago", className: "bg-emerald-50 text-emerald-700" },
  atrasado: { label: "Atrasado", className: "bg-red-100 text-red-800" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

interface SortOption {
  value: string;
  sort: AgreementSortKey;
  direction: "asc" | "desc";
  label: string;
}

const SORT_OPTIONS: SortOption[] = [
  {
    value: "client-asc",
    sort: "client",
    direction: "asc",
    label: "Cliente — A → Z",
  },
  {
    value: "client-desc",
    sort: "client",
    direction: "desc",
    label: "Cliente — Z → A",
  },
  {
    value: "amount-asc",
    sort: "amount",
    direction: "asc",
    label: "Valor total — menor → maior",
  },
  {
    value: "amount-desc",
    sort: "amount",
    direction: "desc",
    label: "Valor total — maior → menor",
  },
  {
    value: "dueDate-asc",
    sort: "dueDate",
    direction: "asc",
    label: "Próximo vencimento — mais antigo",
  },
  {
    value: "dueDate-desc",
    sort: "dueDate",
    direction: "desc",
    label: "Próximo vencimento — mais recente",
  },
  {
    value: "installmentCount-asc",
    sort: "installmentCount",
    direction: "asc",
    label: "Quantidade de parcelas — menor → maior",
  },
  {
    value: "installmentCount-desc",
    sort: "installmentCount",
    direction: "desc",
    label: "Quantidade de parcelas — maior → menor",
  },
  { value: "status-asc", sort: "status", direction: "asc", label: "Status" },
  {
    value: "createdAt-desc",
    sort: "createdAt",
    direction: "desc",
    label: "Data de criação — mais recente",
  },
  {
    value: "createdAt-asc",
    sort: "createdAt",
    direction: "asc",
    label: "Data de criação — mais antiga",
  },
  {
    value: "agreementNumber-asc",
    sort: "agreementNumber",
    direction: "asc",
    label: "Número do acordo — crescente",
  },
  {
    value: "agreementNumber-desc",
    sort: "agreementNumber",
    direction: "desc",
    label: "Número do acordo — decrescente",
  },
];
const DEFAULT_SORT_VALUE = "client-asc";

const inputClass =
  "w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

function currentSaoPauloParts(): { month: number; year: number } {
  const [year, month] = dateKeyInSaoPaulo().split("-").map(Number);
  return { month, year };
}

interface IndicatorCard {
  label: string;
  value: number;
  icon: typeof HandCoins;
  tone: string;
}

/** Uma linha de 4 cards (Previsto/Pago/Pendente/Atrasado) — reaproveitada
 * para a linha "Escritório" e a linha "Cliente", nunca somadas entre si. */
function IndicatorCards({
  items,
  loading,
  hasData,
}: {
  items: IndicatorCard[];
  loading: boolean;
  hasData: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((card) => (
        <div
          key={card.label}
          className={cn(
            "rounded-xl border border-gray-200 bg-white p-4 transition-opacity",
            loading && !hasData && "animate-pulse",
            loading && hasData && "opacity-60",
          )}
        >
          <div
            className={`mb-2 flex items-center gap-2 text-xs font-medium ${card.tone}`}
          >
            <card.icon className="h-4 w-4" /> {card.label}
          </div>
          <p className="text-lg font-bold text-gray-900">
            {hasData ? formatBRL(card.value) : "—"}
          </p>
        </div>
      ))}
    </div>
  );
}

function officeIndicatorItems(totals: AgreementTotals | undefined) {
  return [
    {
      label: "Previsto (lucro esperado)",
      value: totals?.previsto ?? 0,
      icon: HandCoins,
      tone: "text-blue-700",
    },
    {
      label: "Pago (lucro realizado)",
      value: totals?.pago ?? 0,
      icon: CheckCircle2,
      tone: "text-emerald-700",
    },
    {
      label: "Pendente",
      value: totals?.pendente ?? 0,
      icon: Clock3,
      tone: "text-amber-700",
    },
    {
      label: "Atrasado",
      value: totals?.atrasado ?? 0,
      icon: AlertTriangle,
      tone: "text-red-700",
    },
  ];
}

function partnerIndicatorItems(totals: AgreementTotals | undefined) {
  return [
    {
      label: "Previsto",
      value: totals?.previsto ?? 0,
      icon: HandCoins,
      tone: "text-blue-700",
    },
    {
      label: "Repassado (parcela paga)",
      value: totals?.pago ?? 0,
      icon: CheckCircle2,
      tone: "text-emerald-700",
    },
    {
      label: "Pendente",
      value: totals?.pendente ?? 0,
      icon: Clock3,
      tone: "text-amber-700",
    },
    {
      label: "Atrasado",
      value: totals?.atrasado ?? 0,
      icon: AlertTriangle,
      tone: "text-red-700",
    },
  ];
}

function clientIndicatorItems(totals: AgreementTotals | undefined) {
  return [
    {
      label: "Previsto",
      value: totals?.previsto ?? 0,
      icon: HandCoins,
      tone: "text-blue-700",
    },
    {
      label: "Pago",
      value: totals?.pago ?? 0,
      icon: CheckCircle2,
      tone: "text-emerald-700",
    },
    {
      label: "Pendente",
      value: totals?.pendente ?? 0,
      icon: Clock3,
      tone: "text-amber-700",
    },
    {
      label: "Atrasado",
      value: totals?.atrasado ?? 0,
      icon: AlertTriangle,
      tone: "text-red-700",
    },
  ];
}

/** Conteúdo da linha expandida: parcelas do acordo, buscadas sob demanda
 * (GET /api/painel/acordos/:id) — a listagem nunca traz todas as parcelas
 * de todos os acordos de uma vez. Somente leitura; edição continua na
 * página de detalhe do acordo. */
function ExpandedInstallments({
  loading,
  error,
  agreement,
}: {
  loading: boolean;
  error?: string;
  agreement?: AgreementDTO;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-2 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando parcelas…
      </div>
    );
  }
  if (error) {
    return <p className="py-2 text-sm text-red-600">{error}</p>;
  }
  if (!agreement) return null;

  return (
    <div className="space-y-2 py-1">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Parcelas do acordo {agreement.agreementNumber}
        </p>
        <Link
          href={`/painel/acordos/${agreement.id}`}
          className="shrink-0 text-xs font-medium text-primary-dark hover:underline"
        >
          Ver acordo completo →
        </Link>
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-[520px] w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              {["Parcela", "Vencimento", "Valor", "Status", "Pagamento"].map(
                (label) => (
                  <th key={label} className="px-3 py-2">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {agreement.installments.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap px-3 py-2">
                  {item.installmentNumber}/{item.installmentTotal}
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  {formatDate(item.dueDate)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                  {formatBRL(item.amount)}
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-medium ${INSTALLMENT_STATUS[item.status].className}`}
                  >
                    {INSTALLMENT_STATUS[item.status].label}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  {formatDate(item.paidAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AcordosList({
  clientId,
  processId,
}: {
  clientId?: number;
  processId?: number;
}) {
  const isEmbedded = Boolean(clientId || processId);
  const [data, setData] = useState<AgreementListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [sortValue, setSortValue] = useState(DEFAULT_SORT_VALUE);
  const [selectedClient, setSelectedClient] = useState<ComboboxOption | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [exporting, setExporting] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [expandedData, setExpandedData] = useState<
    Record<number, AgreementDTO>
  >({});
  const [expandedLoading, setExpandedLoading] = useState<
    Record<number, boolean>
  >({});
  const [expandedError, setExpandedError] = useState<Record<number, string>>(
    {},
  );

  const initialPeriod = useMemo(currentSaoPauloParts, []);
  const [periodMonth, setPeriodMonth] = useState<number | null>(
    initialPeriod.month,
  );
  const [periodYear, setPeriodYear] = useState(initialPeriod.year);
  const yearOptions = useMemo(() => {
    const base = initialPeriod.year;
    return Array.from({ length: 7 }, (_, index) => base - 5 + index);
  }, [initialPeriod.year]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQ(params.get("q") ?? "");
    setStatus(params.get("status") ?? "");
    setFrom(params.get("from") ?? "");
    setTo(params.get("to") ?? "");
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
    setResponsibleId(params.get("responsibleId") ?? "");
    const urlSort = params.get("sort");
    const urlDirection = params.get("direction");
    const matchedSort = SORT_OPTIONS.find(
      (option) => option.sort === urlSort && option.direction === urlDirection,
    );
    if (matchedSort) setSortValue(matchedSort.value);
    const urlPeriodYear = params.get("periodYear");
    if (urlPeriodYear) {
      setPeriodYear(Number(urlPeriodYear));
      setPeriodMonth(
        params.get("periodMonth") ? Number(params.get("periodMonth")) : null,
      );
    }
    fetch("/api/painel/advogados")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => setUsers(result?.users ?? []))
      .catch(() => setUsers([]));
  }, []);

  const sortOption =
    SORT_OPTIONS.find((option) => option.value === sortValue) ??
    SORT_OPTIONS[0];

  const effectiveClientId = clientId ?? selectedClient?.id;
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page) });
    if (q.trim()) value.set("q", q.trim());
    if (status) value.set("status", status);
    if (from) value.set("from", from);
    if (to) value.set("to", to);
    if (createdFrom) value.set("createdFrom", createdFrom);
    if (createdTo) value.set("createdTo", createdTo);
    if (responsibleId) value.set("responsibleId", responsibleId);
    if (effectiveClientId) value.set("clientId", String(effectiveClientId));
    if (processId) value.set("processId", String(processId));
    value.set("sort", sortOption.sort);
    value.set("direction", sortOption.direction);
    value.set("periodYear", String(periodYear));
    if (periodMonth) value.set("periodMonth", String(periodMonth));
    return value;
  }, [
    createdFrom,
    createdTo,
    effectiveClientId,
    from,
    page,
    periodMonth,
    periodYear,
    processId,
    q,
    responsibleId,
    sortOption.direction,
    sortOption.sort,
    status,
    to,
  ]);

  async function handleExport() {
    setExporting(true);
    try {
      const filters: Record<string, unknown> = {};
      if (q.trim()) filters.q = q.trim();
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
      if (!isEmbedded && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}?${params.toString()}`,
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao carregar acordos",
      );
    } finally {
      setLoading(false);
    }
  }, [isEmbedded, params]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function toggleExpand(agreementId: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(agreementId)) next.delete(agreementId);
      else next.add(agreementId);
      return next;
    });
    if (expandedData[agreementId] || expandedLoading[agreementId]) return;
    setExpandedLoading((prev) => ({ ...prev, [agreementId]: true }));
    setExpandedError((prev) => ({ ...prev, [agreementId]: "" }));
    try {
      const response = await fetch(`/api/painel/acordos/${agreementId}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar");
      setExpandedData((prev) => ({ ...prev, [agreementId]: result.agreement }));
    } catch (cause) {
      setExpandedError((prev) => ({
        ...prev,
        [agreementId]:
          cause instanceof Error ? cause.message : "Erro ao carregar parcelas",
      }));
    } finally {
      setExpandedLoading((prev) => ({ ...prev, [agreementId]: false }));
    }
  }

  function clearFilters() {
    setQ("");
    setStatus("");
    setFrom("");
    setTo("");
    setCreatedFrom("");
    setCreatedTo("");
    setResponsibleId("");
    if (!clientId) setSelectedClient(null);
    setSortValue(DEFAULT_SORT_VALUE);
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    q ||
      status ||
      from ||
      to ||
      createdFrom ||
      createdTo ||
      responsibleId ||
      (!clientId && selectedClient) ||
      sortValue !== DEFAULT_SORT_VALUE,
  );

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;
  const newHref = effectiveClientId
    ? `/painel/acordos/novo?clienteId=${effectiveClientId}`
    : "/painel/acordos/novo";
  const hasDespesaLegado = data?.rows.some((row) => row.type === "despesa");
  const periodLabel = data
    ? data.period.month
      ? `${MONTHS_PT[data.period.month - 1]} / ${data.period.year}`
      : `Ano inteiro / ${data.period.year}`
    : "";

  return (
    <div className="space-y-5">
      {!isEmbedded && (
        <div className="flex flex-wrap items-start justify-end gap-3">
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

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-700">
              Indicadores {data ? `— ${periodLabel}` : ""}
            </h2>
            {loading && data && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-gray-400"
                aria-label="Atualizando indicadores"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Select
              aria-label="Mês do período"
              compact
              placeholder=""
              value={periodMonth === null ? "all" : String(periodMonth)}
              onChange={(event) =>
                setPeriodMonth(
                  event.target.value === "all"
                    ? null
                    : Number(event.target.value),
                )
              }
            >
              <option value="all">Ano inteiro</option>
              {MONTHS_PT.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Ano do período"
              compact
              placeholder=""
              value={String(periodYear)}
              onChange={(event) => setPeriodYear(Number(event.target.value))}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Escritório
              <span className="ml-2 font-normal normal-case tracking-normal text-gray-400">
                receita líquida, já sem a participação dos parceiros
              </span>
            </h3>
            <IndicatorCards
              items={officeIndicatorItems(data?.totals.office)}
              loading={loading}
              hasData={Boolean(data)}
            />
          </div>
          {(data?.totals.partner.previsto ?? 0) > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Advogados parceiros
                <span className="ml-2 font-normal normal-case tracking-normal text-gray-400">
                  participação herdada do processo — já descontada do bloco
                  Escritório
                </span>
              </h3>
              <IndicatorCards
                items={partnerIndicatorItems(data?.totals.partner)}
                loading={loading}
                hasData={Boolean(data)}
              />
            </div>
          )}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Cliente
            </h3>
            <IndicatorCards
              items={clientIndicatorItems(data?.totals.client)}
              loading={loading}
              hasData={Boolean(data)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <label className="relative block">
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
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
            value={sortValue}
            onChange={(e) => {
              setSortValue(e.target.value);
              setPage(1);
            }}
            aria-label="Ordenar por"
            placeholder=""
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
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
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 sm:max-w-xs sm:flex-1">
            <span className="mb-1 block text-xs font-medium text-gray-500">
              Vencimento
            </span>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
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
          <div className="min-w-0 sm:max-w-xs sm:flex-1">
            <span className="mb-1 block text-xs font-medium text-gray-500">
              Criado em
            </span>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <input
                aria-label="Criado a partir de"
                type="date"
                value={createdFrom}
                onChange={(e) => {
                  setCreatedFrom(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
              <input
                aria-label="Criado até"
                type="date"
                value={createdTo}
                onChange={(e) => {
                  setCreatedTo(e.target.value);
                  setPage(1);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 sm:ml-auto"
          >
            <FilterX className="h-4 w-4" /> Limpar filtros
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {!data ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando acordos…
        </div>
      ) : (
        <div
          className={cn(
            "space-y-5 transition-opacity",
            loading && "opacity-60",
          )}
        >
          {data.rows.length ? (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="w-10 px-2 py-3">
                        <span className="sr-only">Expandir</span>
                      </th>
                      {[
                        "Cliente",
                        "Parcelas",
                        "Valor total",
                        "Próximo vencimento",
                        ...(hasDespesaLegado ? ["Tipo"] : []),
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
                    {data.rows.map((row) => {
                      const isExpanded = expandedIds.has(row.id);
                      const panelId = `acordo-parcelas-${row.id}`;
                      return (
                        <Fragment key={row.id}>
                          <tr className="hover:bg-gray-50">
                            <td className="px-2 py-3">
                              <button
                                type="button"
                                onClick={() => toggleExpand(row.id)}
                                aria-expanded={isExpanded}
                                aria-controls={panelId}
                                aria-label={
                                  isExpanded
                                    ? `Recolher parcelas do acordo ${row.agreementNumber}`
                                    : `Expandir parcelas do acordo ${row.agreementNumber}`
                                }
                                className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary/30"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronRight className="h-4 w-4" />
                                )}
                              </button>
                            </td>
                            <td className="max-w-[220px] truncate px-4 py-3 font-medium text-gray-900">
                              <Link
                                href={`/painel/clientes/${row.clientId}?tab=acordos`}
                                className="hover:text-primary"
                              >
                                {row.clientName}
                              </Link>
                              <div className="truncate text-xs font-normal text-gray-400">
                                {row.company || row.processNumber || "—"}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {row.paidCount} de {row.installmentCount} pagas
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">
                              {formatBRL(row.totalAmount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              {formatDate(row.nextDueDate)}
                            </td>
                            {hasDespesaLegado && (
                              <td className="whitespace-nowrap px-4 py-3">
                                {row.type === "receita"
                                  ? "A receber"
                                  : "A pagar"}
                              </td>
                            )}
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                              >
                                {STATUS[row.status].label}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <Link
                                href={`/painel/acordos/${row.id}`}
                                className="font-medium text-primary-dark hover:underline"
                              >
                                Abrir
                              </Link>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr id={panelId}>
                              <td
                                colSpan={hasDespesaLegado ? 8 : 7}
                                className="bg-gray-50/70 px-4 py-2"
                              >
                                <ExpandedInstallments
                                  loading={Boolean(expandedLoading[row.id])}
                                  error={expandedError[row.id]}
                                  agreement={expandedData[row.id]}
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 md:hidden">
                {data.rows.map((row) => {
                  const isExpanded = expandedIds.has(row.id);
                  const panelId = `acordo-parcelas-m-${row.id}`;
                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border border-gray-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-gray-900">
                            {row.clientName}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {row.company ||
                              row.processNumber ||
                              "Sem empresa/processo"}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${STATUS[row.status].className}`}
                        >
                          {STATUS[row.status].label}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <span className="text-gray-500">
                          Acordo {row.agreementNumber}
                        </span>
                        <strong className="text-right tabular-nums">
                          {formatBRL(row.totalAmount)}
                        </strong>
                        <span className="text-gray-500">
                          {row.paidCount} de {row.installmentCount} pagas
                        </span>
                        <span className="text-right text-gray-500">
                          Próx.: {formatDate(row.nextDueDate)}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
                        <button
                          type="button"
                          onClick={() => toggleExpand(row.id)}
                          aria-expanded={isExpanded}
                          aria-controls={panelId}
                          className="inline-flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                          Parcelas
                        </button>
                        <Link
                          href={`/painel/acordos/${row.id}`}
                          className="text-sm font-medium text-primary-dark hover:underline"
                        >
                          Abrir
                        </Link>
                      </div>
                      {isExpanded && (
                        <div id={panelId} className="mt-2">
                          <ExpandedInstallments
                            loading={Boolean(expandedLoading[row.id])}
                            error={expandedError[row.id]}
                            agreement={expandedData[row.id]}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500">
                <span>
                  {data.total} acordos · página {data.page} de {totalPages}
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
              <p className="text-sm text-gray-500">Nenhum acordo encontrado.</p>
              <Link
                href={newHref}
                className="mt-2 inline-block text-sm font-medium text-primary-dark hover:underline"
              >
                Cadastrar acordo
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
