"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Eye,
  Trash2,
  Loader2,
  Repeat,
} from "lucide-react";
import {
  ENTRY_STATUS_META,
  CATEGORY_LABELS,
  formatBRL,
} from "@/lib/financeiro/labels";
import type {
  EntryDetailResult,
  EntryDTO,
  EntryListResult,
  InstallmentGroupSummary,
} from "@/lib/financeiro/types";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/Select";
import RentabilidadeHome from "@/components/painel/rentabilidade/RentabilidadeHome";
import PeriodFilter, {
  defaultPeriodFilters,
  periodLabel,
  periodRange,
  type PeriodFilterState,
} from "@/components/painel/PeriodFilter";
import { formatDateBR, parseDateInput, saoPauloDateKey } from "@/lib/datas";
import { parseMoneyInput } from "@/lib/money";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import { RecurrentEntryBadge } from "@/components/painel/recorrencias/RecurrenceBadges";
import FinanceOverviewSection from "@/components/painel/financeiro-overview/FinanceOverviewSection";

export default function FinanceiroList() {
  const [data, setData] = useState<EntryListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [clientPending, setClientPending] = useState(false);
  // Período único da tela: comanda os indicadores, a tabela e a
  // Rentabilidade embutida. Antes eram dois seletores independentes (datas
  // aqui + período próprio da Rentabilidade logo abaixo), que podiam mostrar
  // meses diferentes na mesma tela.
  const [period, setPeriod] = useState<PeriodFilterState>(defaultPeriodFilters);
  const { from, to } = periodRange(period);
  const [page, setPage] = useState(1);
  // Visão Geral (F4B): recarrega depois de baixa/exclusão feitas aqui. Criar,
  // cancelar e sincronizar acontecem em outras telas — ao voltar, a página
  // monta de novo e busca dados novos.
  const [overviewVersion, setOverviewVersion] = useState(0);

  // Agrupamento de parcelas (Épico 04) — parcelas carregadas sob demanda ao
  // expandir um título, reaproveitando o endpoint de detalhe já existente.
  const [expandedGroups, setExpandedGroups] = useState<
    Record<string, EntryDTO[] | undefined>
  >({});
  const [expandingGroup, setExpandingGroup] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialType = params.get("type");
    const initialStatus = params.get("status");
    if (initialType === "receita" || initialType === "despesa")
      setType(initialType);
    if (
      initialStatus === "pendente" ||
      initialStatus === "vencido" ||
      initialStatus === "pago" ||
      initialStatus === "parcial" ||
      initialStatus === "cancelado" ||
      initialStatus === "aberto"
    )
      setStatus(initialStatus);
    if (params.get("clientPending") === "true") setClientPending(true);
    // Link externo com ?from/&to (ex.: vindo de um card) vira período
    // personalizado — o seletor mensal não tem como representar um intervalo
    // arbitrário.
    const initialFrom = params.get("from") ?? "";
    const initialTo = params.get("to") ?? "";
    if (initialFrom || initialTo) {
      setPeriod((current) => ({
        ...current,
        kind: "custom",
        from: initialFrom,
        to: initialTo,
      }));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      if (clientPending) params.set("clientPending", "true");
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("page", String(page));

      const res = await fetch(`/api/painel/financeiro?${params.toString()}`);
      if (res.ok) setData(await res.json());
      setExpandedGroups({});
    } finally {
      setLoading(false);
    }
  }, [type, status, q, clientPending, from, to, page]);

  // Trocar de período recomeça na primeira página (senão a tela pode abrir
  // numa página que não existe mais no novo recorte).
  useEffect(() => {
    setPage(1);
  }, [from, to]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  // Gera as recorrências que faltam (idempotente), uma vez por dia por
  // navegador. Sem permissão de criar, a rota responde 403 e nada acontece.
  useEffect(() => {
    const key = `financeiro:recorrencias-sync:${saoPauloDateKey()}`;
    if (window.localStorage.getItem(key)) return;
    fetch("/api/painel/financeiro/recorrencias/sincronizar", {
      method: "POST",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((result: { created?: number } | null) => {
        if (!result) return;
        window.localStorage.setItem(key, "1");
        if ((result.created ?? 0) > 0) {
          setOverviewVersion((v) => v + 1);
          void load();
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez ao abrir
  }, []);

  const toggleExpand = async (groupId: string, sampleEntryId: number) => {
    if (expandedGroups[groupId]) {
      setExpandedGroups((prev) => ({ ...prev, [groupId]: undefined }));
      return;
    }
    setExpandingGroup(groupId);
    try {
      const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
      if (res.ok) {
        const detail: EntryDetailResult = await res.json();
        setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
      }
    } finally {
      setExpandingGroup(null);
    }
  };

  const refreshExpandedGroup = async (
    groupId: string,
    sampleEntryId: number,
  ) => {
    const res = await fetch(`/api/painel/financeiro/${sampleEntryId}`);
    if (res.ok) {
      const detail: EntryDetailResult = await res.json();
      setExpandedGroups((prev) => ({ ...prev, [groupId]: detail.title }));
    }
  };

  const togglePaid = async (e: EntryDTO) => {
    let payload: Record<string, unknown> = { paid: false };
    if (e.status !== "pago") {
      const informed = window.prompt(
        "Data efetiva do pagamento (DD/MM/AAAA):",
        formatDateBR(saoPauloDateKey()),
      );
      if (!informed) return;
      // O usuário informa DD/MM/AAAA; a API recebe o valor técnico YYYY-MM-DD.
      const paidAt = parseDateInput(informed);
      if (!paidAt) {
        alert(
          "Data inválida. Informe uma data que exista, no formato DD/MM/AAAA (ex.: 30/09/2026).",
        );
        return;
      }
      // Parcial: o valor sugerido completa o pagamento (soma ao já pago).
      const alreadyPaid = e.status === "parcial" ? (e.paidAmount ?? 0) : 0;
      const informedAmount = window.prompt(
        e.status === "parcial"
          ? `Já pago ${formatBRL(alreadyPaid)}; saldo ${formatBRL(e.remainingAmount)}.\nValor recebido agora (R$):`
          : "Valor efetivamente pago (R$) — menor que o valor deixa o lançamento parcial:",
        String(e.status === "parcial" ? e.remainingAmount : e.amount).replace(
          ".",
          ",",
        ),
      );
      if (!informedAmount) return;
      const nowPaid = parseMoneyInput(informedAmount);
      if (!Number.isFinite(nowPaid) || nowPaid <= 0) {
        alert("Valor inválido.");
        return;
      }
      payload = {
        paid: true,
        paidAt,
        paidAmount: Math.round((alreadyPaid + nowPaid) * 100) / 100,
      };
    }
    const { res, data, declined } = await fetchWithConfirmation(
      `/api/painel/financeiro/${e.id}`,
      { method: "PATCH", body: payload },
    );
    if (declined) return;
    if (res.ok) {
      setOverviewVersion((v) => v + 1);
      await load();
      if (e.installmentGroupId)
        await refreshExpandedGroup(e.installmentGroupId, e.id);
    } else
      alert(
        (data.error as string) || "Não foi possível atualizar o lançamento.",
      );
  };

  const remove = async (e: EntryDTO) => {
    if (!confirm(`Excluir o lançamento "${e.description}"?`)) return;
    const res = await fetch(`/api/painel/financeiro/${e.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setOverviewVersion((v) => v + 1);
      load();
    } else if (res.status === 403)
      alert("Apenas administradores podem excluir lançamentos.");
    else {
      // 409 traz a orientação do domínio (ex.: lançamento pago → cancelar).
      const d = await res.json().catch(() => ({}));
      alert(
        res.status === 409 && d.error
          ? d.error
          : "Não foi possível excluir o lançamento.",
      );
    }
  };

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      {/* 1. Indicadores */}
      <div className="flex items-center justify-end flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/painel/financeiro/recorrencias">
            <Repeat className="w-4 h-4" aria-hidden /> Despesas recorrentes
          </Link>
        </Button>
        <Button asChild>
          <Link href="/painel/financeiro/novo">
            <Plus className="w-4 h-4" /> Novo lançamento
          </Link>
        </Button>
      </div>

      {/* 2. Período — um só para toda a tela. */}
      <div className="bg-white rounded-xl border border-gray-200 p-3">
        <PeriodFilter value={period} onChange={setPeriod} loading={loading} />
      </div>

      {/* 3. Visão geral financeira (F4B) — mesmo período, dados da F4A. */}
      <FinanceOverviewSection
        from={from}
        to={to}
        periodKind={period.kind}
        periodLabel={periodLabel(period)}
        refreshKey={overviewVersion}
      />

      {/* 4. Indicadores por vencimento (os de antes) — recolhidos, intactos. */}
      {data && (
        <details className="group rounded-xl border border-gray-200 bg-white">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-sm font-semibold text-gray-900">
                Detalhamento por vencimento
              </span>
              <span className="block text-xs text-gray-500">
                Indicadores pela data de vencimento · {periodLabel(period)}
              </span>
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="space-y-3 px-4 pb-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="Previsto no período"
                value={data.summary.periodo.previsto}
                tone="blue"
                hint="Receita do escritório que vence neste período — inclui parcela de acordo ainda não recebida."
              />
              <SummaryCard
                label="Recebido (líquido do escritório)"
                value={data.summary.periodo.recebido}
                tone="emerald"
                hint={`Bruto recebido ${formatBRL(data.summary.periodo.brutoRecebido)} − parte dos parceiros ${formatBRL(data.summary.periodo.parceirosRecebido)}.`}
              />
              <SummaryCard
                label="A receber"
                value={data.summary.periodo.aReceber}
                tone="amber"
                hint="Vence neste período e ainda não venceu."
              />
              <SummaryCard
                label="Atrasado"
                value={data.summary.periodo.atrasado}
                tone="red"
                hint="Venceu neste período e não foi recebido."
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <SummaryCard
                label="Bruto recebido"
                value={data.summary.periodo.brutoRecebido}
                tone="slate"
                hint="Honorários do escritório recebidos, antes dos parceiros (sem a parte do cliente nos acordos)."
              />
              <SummaryCard
                label="Parte dos parceiros (recebido)"
                value={data.summary.periodo.parceirosRecebido}
                tone="violet"
                hint="Proporcional ao que entrou — parcela paga em parte gera a parte proporcional."
              />
              <SummaryCard
                label="Líquido do escritório"
                value={data.summary.periodo.recebido}
                tone="emerald"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="Honorários brutos"
                value={data.summary.periodo.bruto}
                tone="slate"
                hint="Antes da participação dos advogados parceiros."
              />
              <SummaryCard
                label="Participação parceiros"
                value={data.summary.periodo.parceiros}
                tone="violet"
                hint="Fatia dos advogados parceiros — só transita, não é receita do escritório."
              />
              <SummaryCard
                label="Despesas no período"
                value={data.summary.periodo.despesas}
                tone="red"
              />
              <SummaryCard
                label="Saldo do período"
                value={data.summary.periodo.saldo}
                tone="slate"
                hint="Recebido menos despesas pagas no período."
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="A receber (carteira total)"
                value={data.summary.aReceber}
                tone="amber"
                hint="Tudo que falta receber, sem recorte de período."
              />
              <SummaryCard
                label="A pagar (carteira total)"
                value={data.summary.aPagar}
                tone="red"
              />
            </div>
          </div>
        </details>
      )}

      {/* 5. Rentabilidade — mesmo componente/cálculos, seguindo o período
          escolhido acima (sem seletor próprio). */}
      <RentabilidadeHome embedded period={period} />

      {/* 6. Filtros da tabela */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <FilterSelect
          aria-label="Tipo de lançamento"
          placeholder="Receitas e despesas"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          <option value="receita">Receitas</option>
          <option value="despesa">Despesas</option>
        </FilterSelect>

        <FilterSelect
          aria-label="Status do lançamento"
          placeholder="Todos os status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="pendente">Pendentes</option>
          <option value="aberto">Carteira aberta</option>
          <option value="vencido">Vencidos</option>
          <option value="parcial">Pagos em parte</option>
          <option value="pago">Pagos</option>
          <option value="cancelado">Cancelados</option>
        </FilterSelect>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={clientPending}
            onChange={(e) => {
              setClientPending(e.target.checked);
              setPage(1);
            }}
          />
          Só cliente a vincular
        </label>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por descrição ou cliente…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm"
          />
        </div>
      </div>

      {/* 7. Lançamentos */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Descrição</th>
                <th className="px-4 py-3 font-medium">Cliente/Vínculo</th>
                <th className="px-4 py-3 font-medium">Categoria</th>
                <th className="px-4 py-3 font-medium">Vencimento</th>
                <th className="px-4 py-3 font-medium text-right">Valor</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Carregando…
                  </td>
                </tr>
              )}
              {!loading && data?.entries.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    Nenhum lançamento encontrado com esses filtros.
                  </td>
                </tr>
              )}
              {!loading &&
                data &&
                renderRows({
                  data,
                  expandedGroups,
                  expandingGroup,
                  toggleExpand,
                  togglePaid,
                  remove,
                })}
            </tbody>
          </table>
        </div>

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm text-gray-500">
            <span>
              {data.total} lançamentos · página {data.page} de {totalPages}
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

function renderRows({
  data,
  expandedGroups,
  expandingGroup,
  toggleExpand,
  togglePaid,
  remove,
}: {
  data: EntryListResult;
  expandedGroups: Record<string, EntryDTO[] | undefined>;
  expandingGroup: string | null;
  toggleExpand: (groupId: string, sampleEntryId: number) => void;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
}) {
  const rendered = new Set<string>();
  const rows: React.ReactNode[] = [];

  for (const e of data.entries) {
    const gid = e.installmentGroupId;
    if (gid) {
      if (rendered.has(gid)) continue;
      rendered.add(gid);
      const summary = data.groupSummaries[gid];
      const isExpanded = Boolean(expandedGroups[gid]);
      rows.push(
        <GroupRow
          key={`group-${gid}`}
          entry={e}
          summary={summary}
          expanded={isExpanded}
          loading={expandingGroup === gid}
          onToggle={() => toggleExpand(gid, e.id)}
        />,
      );
      if (isExpanded) {
        for (const parcel of expandedGroups[gid] ?? []) {
          rows.push(
            <EntryRow
              key={parcel.id}
              e={parcel}
              indented
              togglePaid={togglePaid}
              remove={remove}
            />,
          );
        }
      }
      continue;
    }
    rows.push(
      <EntryRow key={e.id} e={e} togglePaid={togglePaid} remove={remove} />,
    );
  }

  return rows;
}

function ClienteVinculoCell({
  e,
}: {
  e: Pick<
    EntryDTO,
    "clientId" | "clientName" | "clientPending" | "id" | "type"
  >;
}) {
  if (e.clientId && e.clientName) {
    return (
      <Link
        href={`/painel/clientes/${e.clientId}?tab=financeiro&entryId=${e.id}`}
        className="font-medium text-primary-dark hover:underline"
      >
        {e.clientName}
      </Link>
    );
  }
  if (e.clientPending) {
    return (
      <Link
        href={`/painel/financeiro/${e.id}/editar`}
        className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
      >
        Cliente a vincular
      </Link>
    );
  }
  return (
    <span className="text-gray-400">
      {e.type === "despesa" ? "Escritório" : "—"}
    </span>
  );
}

/** Linha de lançamento (exportada para os testes de marcação). */
export function EntryRow({
  e,
  indented,
  togglePaid,
  remove,
}: {
  e: EntryDTO;
  indented?: boolean;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
}) {
  const meta = ENTRY_STATUS_META[e.status];
  const isReceita = e.type === "receita";
  return (
    <tr
      className={
        indented ? "bg-gray-50/60 hover:bg-gray-50" : "hover:bg-gray-50"
      }
      title={e.description}
    >
      <td className="px-4 py-3">
        <span
          className={
            indented ? "pl-6 text-gray-600" : "font-medium text-gray-900"
          }
        >
          {indented && "↳ "}
          {e.description}
        </span>
        {e.installmentTotal > 1 && (
          <span className="ml-2 text-xs text-gray-400">
            Parcela {e.installmentNumber}/{e.installmentTotal}
          </span>
        )}
        {e.recurrenceId && (
          <RecurrentEntryBadge recurrenceId={e.recurrenceId} />
        )}
      </td>
      <td className="px-4 py-3">
        <ClienteVinculoCell e={e} />
      </td>
      <td className="px-4 py-3 text-gray-500">
        {e.category ? (CATEGORY_LABELS[e.category] ?? e.category) : "—"}
      </td>
      <td className="px-4 py-3 text-gray-500">{formatDateBR(e.dueDate)}</td>
      <td
        className={`px-4 py-3 text-right font-medium ${isReceita ? "text-emerald-700" : "text-red-600"}`}
      >
        {isReceita ? "+" : "−"} {formatBRL(e.amount)}
      </td>
      <td className="px-4 py-3">
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${meta.badge}`}
        >
          {meta.label}
        </span>
        {e.status === "parcial" && (
          <span className="mt-0.5 block text-[11px] text-gray-500">
            falta {formatBRL(e.remainingAmount)}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/painel/financeiro/${e.id}`}
            title="Abrir"
            className="text-gray-400 hover:text-primary p-1"
          >
            <Eye className="w-4 h-4" />
          </Link>
          <button
            onClick={() => togglePaid(e)}
            title={
              e.status === "pago"
                ? "Reabrir"
                : e.status === "parcial"
                  ? "Completar pagamento"
                  : "Dar baixa"
            }
            className="text-gray-400 hover:text-emerald-600 p-1"
          >
            {e.status === "pago" ? (
              <CircleCheck className="w-5 h-5 text-emerald-500" />
            ) : (
              <CircleDashed className="w-5 h-5" />
            )}
          </button>
          {/* Ocorrência de recorrência não é excluída (o período seria
              recriado) — cancela-se pelo detalhe do lançamento. */}
          {!e.recurrenceId && (
            <button
              onClick={() => remove(e)}
              title="Excluir"
              className="text-gray-300 hover:text-red-600 p-1"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function GroupRow({
  entry,
  summary,
  expanded,
  loading,
  onToggle,
}: {
  entry: EntryDTO;
  summary: InstallmentGroupSummary | undefined;
  expanded: boolean;
  loading: boolean;
  onToggle: () => void;
}) {
  const isReceita = entry.type === "receita";
  const totalCount = summary?.totalCount ?? entry.installmentTotal;
  const paidCount = summary?.paidCount ?? 0;
  const pendingCount = summary?.pendingCount ?? 0;
  const totalAmount = summary?.totalAmount ?? entry.amount;

  return (
    <tr className="bg-gray-50/40 hover:bg-gray-50">
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex items-center gap-1.5 font-medium text-gray-900 hover:text-primary-dark"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
          ) : expanded ? (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-400" />
          )}
          {entry.description}
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 pl-6 text-xs text-gray-500">
          <span>{totalCount} parcelas</span>
          {paidCount > 0 && (
            <span className="text-emerald-600">{paidCount} pagas</span>
          )}
          {pendingCount > 0 && (
            <span className="text-amber-600">{pendingCount} pendentes</span>
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <ClienteVinculoCell e={entry} />
      </td>
      <td className="px-4 py-3 text-gray-500">
        {entry.category
          ? (CATEGORY_LABELS[entry.category] ?? entry.category)
          : "—"}
      </td>
      <td className="px-4 py-3 text-gray-500">
        {summary?.nextDueDate ? formatDateBR(summary.nextDueDate) : "—"}
      </td>
      <td
        className={`px-4 py-3 text-right font-medium ${isReceita ? "text-emerald-700" : "text-red-600"}`}
      >
        {isReceita ? "+" : "−"} {formatBRL(totalAmount)}
      </td>
      <td className="px-4 py-3">
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
            pendingCount === 0 && totalCount > 0
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {pendingCount === 0 && totalCount > 0 ? "Pago" : "Em aberto"}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/painel/financeiro/${entry.id}`}
            title="Abrir título"
            className="text-gray-400 hover:text-primary p-1"
          >
            <Eye className="w-4 h-4" />
          </Link>
        </div>
      </td>
    </tr>
  );
}

const TONE: Record<string, string> = {
  amber: "text-amber-600",
  emerald: "text-emerald-600",
  red: "text-red-600",
  slate: "text-gray-900",
  blue: "text-blue-700",
  violet: "text-violet-700",
};

function SummaryCard({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number;
  tone: string;
  /** Explica de onde vem o número — o vocabulário financeiro daqui
   * (previsto x a receber x atrasado) não é óbvio sem isso. */
  hint?: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
        {label}
      </p>
      <p className={`text-xl font-bold ${TONE[tone] || "text-gray-900"}`}>
        {formatBRL(value)}
      </p>
      {hint && (
        <p className="mt-1 text-[11px] leading-snug text-gray-400">{hint}</p>
      )}
    </div>
  );
}
