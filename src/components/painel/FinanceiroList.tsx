"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
import PeriodFilter from "@/components/painel/PeriodFilter";
import {
  periodLabel,
  periodRange,
  type PeriodFilterState,
} from "@/lib/financeiro/period-filter";
import PanelBreadcrumbs from "@/components/painel/PanelBreadcrumbs";
import {
  FINANCE_LIST_PATH,
  FINANCE_TABS,
  FINANCE_TAB_LABELS,
  entryDetailHref,
  parseFinancePageState,
  serializeFinancePageState,
  type FinancePageState,
  type FinanceTab,
} from "@/lib/financeiro/page-state";
import { formatDateBR, parseDateInput, saoPauloDateKey } from "@/lib/datas";
import { parseMoneyInput } from "@/lib/money";
import { fetchWithConfirmation } from "@/lib/financeiro/confirm-client";
import { RecurrentEntryBadge } from "@/components/painel/recorrencias/RecurrenceBadges";
import FinanceOverviewSection from "@/components/painel/financeiro-overview/FinanceOverviewSection";

export default function FinanceiroList() {
  const [data, setData] = useState<EntryListResult | null>(null);
  const [loading, setLoading] = useState(true);
  // Aba, período, filtros e página vivem na URL (page-state.ts): voltar do
  // detalhe, recarregar ou copiar o link reabre a tela como estava. Um só
  // período comanda a tela inteira (indicadores, tabela e Rentabilidade).
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const pageState = useMemo(() => parseFinancePageState(search), [search]);
  const { tab, period, type, status, page } = pageState;
  const listQuery = serializeFinancePageState(pageState);
  const { from, to } = periodRange(period);
  // Busca: o campo responde na hora; a URL (e a consulta) seguem com atraso.
  const [q, setQ] = useState(pageState.q);
  const navigate = useCallback(
    (patch: Partial<FinancePageState>) => {
      const query = serializeFinancePageState({ ...pageState, ...patch });
      router.replace(`${pathname}?${query}`, { scroll: false });
    },
    [pageState, pathname, router],
  );
  const setPeriod = (next: PeriodFilterState) =>
    navigate({ period: next, page: 1 });
  const setPage = (next: number) => navigate({ page: next });
  useEffect(() => {
    if (q.trim() === pageState.q) return;
    const timer = setTimeout(() => navigate({ q: q.trim(), page: 1 }), 400);
    return () => clearTimeout(timer);
  }, [q, pageState.q, navigate]);
  const tabHref = (next: FinanceTab) =>
    `${FINANCE_LIST_PATH}?${serializeFinancePageState({
      ...pageState,
      tab: next,
      page: 1,
    })}`;
  // Lista e resumo por competência: só nas abas que os mostram.
  const needsList = tab === "lancamentos" || tab === "competencia";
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

  const load = useCallback(async () => {
    if (!needsList) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      if (status) params.set("status", status);
      if (pageState.q) params.set("q", pageState.q);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("page", String(page));

      const res = await fetch(`/api/painel/financeiro?${params.toString()}`);
      if (res.ok) setData(await res.json());
      setExpandedGroups({});
    } finally {
      setLoading(false);
    }
  }, [needsList, type, status, pageState.q, from, to, page]);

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
      {/* 1. Cabeçalho: onde estou, o que é a tela e as ações principais. */}
      <header className="space-y-3">
        <PanelBreadcrumbs
          items={[
            { label: "Início", href: "/painel" },
            { label: "Financeiro", href: tabHref("visao-geral") },
            { label: FINANCE_TAB_LABELS[tab] },
          ]}
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Financeiro</h1>
            <p className="text-sm text-gray-600">{periodLabel(period)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/painel/financeiro/recorrencias">
                <Repeat className="w-4 h-4" aria-hidden /> Despesas recorrentes
              </Link>
            </Button>
            <Button asChild>
              <Link href="/painel/financeiro/novo">
                <Plus className="w-4 h-4" aria-hidden /> Novo lançamento
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* 2. Período — um só para toda a tela (e para todas as abas). */}
      <div className="bg-white rounded-xl border border-gray-200 p-3">
        <PeriodFilter value={period} onChange={setPeriod} loading={loading} />
      </div>

      {/* 3. Seções — uma de cada vez (divulgação progressiva): antes, visão
          geral, 14 cards, a Rentabilidade inteira e a tabela ficavam
          empilhados na mesma página. */}
      <nav aria-label="Seções do Financeiro" className="-mb-2 overflow-x-auto">
        <ul className="flex min-w-max gap-1 border-b border-gray-200">
          {FINANCE_TABS.map((key) => (
            <li key={key}>
              <Link
                href={tabHref(key)}
                scroll={false}
                aria-current={tab === key ? "page" : undefined}
                className={`-mb-px inline-block border-b-2 px-4 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  tab === key
                    ? "border-brand-primary text-brand-primary"
                    : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900"
                }`}
              >
                {FINANCE_TAB_LABELS[key]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tab === "visao-geral" && (
        <FinanceOverviewSection
          from={from}
          to={to}
          periodKind={period.kind}
          periodLabel={periodLabel(period)}
          refreshKey={overviewVersion}
        />
      )}

      {/* 4. Por competência — outra pergunta, outro eixo: "o que é DESTE
          mês?" (competência; sem ela, o vencimento), não "o que entrou no
          caixa?". Rótulos dizem isso para não colidir com a Visão geral. */}
      {tab === "competencia" && data && (
        <section aria-labelledby="competencia-titulo" className="space-y-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
            <h2 id="competencia-titulo" className="font-semibold">
              Por competência · {periodLabel(period)}
            </h2>
            <p className="mt-1">
              Lançamentos que pertencem a este período pela competência (sem
              ela, pelo vencimento) — pagos em qualquer data. Para o que entrou
              e saiu do caixa neste período, use a Visão geral.
            </p>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryCard
                label="Previsto na competência"
                value={data.summary.periodo.previsto}
                tone="blue"
                hint="Receita do escritório que vence neste período — inclui parcela de acordo ainda não recebida."
              />
              <SummaryCard
                label="Já recebido (líquido)"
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
            <div className="grid grid-cols-2 gap-3">
              <SummaryCard
                label="Já recebido (bruto)"
                value={data.summary.periodo.brutoRecebido}
                tone="slate"
                hint="Honorários do escritório desta competência já recebidos, antes dos parceiros (sem a parte do cliente nos acordos)."
              />
              <SummaryCard
                label="Parte dos parceiros (recebido)"
                value={data.summary.periodo.parceirosRecebido}
                tone="violet"
                hint="Proporcional ao que entrou — parcela paga em parte gera a parte proporcional."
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
                label="Despesas da competência"
                value={data.summary.periodo.despesas}
                tone="red"
                hint={`Pela competência (sem ela, pelo vencimento). Pagas ${formatBRL(data.summary.periodo.despesasPagas)} + a pagar ${formatBRL(data.summary.periodo.despesasAPagar)}.${
                  data.summary.periodo.despesasFuturas > 0
                    ? ` Recorrências já lançadas depois do horizonte: ${formatBRL(data.summary.periodo.despesasFuturas)} (fora deste total).`
                    : ""
                }`}
              />
              <SummaryCard
                label="Saldo da competência"
                value={data.summary.periodo.saldo}
                tone="slate"
                hint="Já recebido menos despesas já pagas desta competência."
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
                hint={`Saldo em aberto, com recorrências só até o horizonte. Inclui repasses a parceiros: ${formatBRL(data.summary.aPagarRepasses)}.`}
              />
            </div>
          </div>
        </section>
      )}

      {/* 5. Rentabilidade — mesmo componente/cálculos, seguindo o período
          escolhido acima (sem seletor próprio). */}
      {tab === "rentabilidade" && (
        <RentabilidadeHome embedded period={period} />
      )}

      {/* 6/7. Lançamentos: filtros + tabela */}
      {tab === "lancamentos" && (
        <section aria-label="Lançamentos" className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
            <FilterSelect
              aria-label="Tipo de lançamento"
              placeholder="Receitas e despesas"
              value={type}
              onChange={(e) =>
                navigate({
                  type: e.target.value as FinancePageState["type"],
                  page: 1,
                })
              }
            >
              <option value="receita">Receitas</option>
              <option value="despesa">Despesas</option>
            </FilterSelect>

            <FilterSelect
              aria-label="Status do lançamento"
              placeholder="Todos os status"
              value={status}
              onChange={(e) =>
                navigate({
                  status: e.target.value as FinancePageState["status"],
                  page: 1,
                })
              }
            >
              <option value="pendente">Pendentes</option>
              <option value="aberto">Carteira aberta</option>
              <option value="vencido">Vencidos</option>
              <option value="parcial">Pagos em parte</option>
              <option value="pago">Pagos</option>
              <option value="cancelado">Cancelados</option>
            </FilterSelect>

            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden
              />
              <input
                type="search"
                aria-label="Buscar lançamentos por descrição ou cliente"
                value={q}
                onChange={(e) => setQ(e.target.value)}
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
                      detailHref: (id) => entryDetailHref(id, listQuery),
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
                    type="button"
                    aria-label="Página anterior"
                    disabled={page <= 1}
                    onClick={() => setPage(Math.max(1, page - 1))}
                    className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Próxima página"
                    disabled={page >= totalPages}
                    onClick={() => setPage(Math.min(totalPages, page + 1))}
                    className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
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
  detailHref,
}: {
  data: EntryListResult;
  expandedGroups: Record<string, EntryDTO[] | undefined>;
  expandingGroup: string | null;
  toggleExpand: (groupId: string, sampleEntryId: number) => void;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
  /** Link do detalhe levando o estado da lista (voltar sem perder filtros). */
  detailHref: (entryId: number) => string;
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
          detailHref={detailHref}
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
              detailHref={detailHref}
            />,
          );
        }
      }
      continue;
    }
    rows.push(
      <EntryRow
        key={e.id}
        e={e}
        togglePaid={togglePaid}
        remove={remove}
        detailHref={detailHref}
      />,
    );
  }

  return rows;
}

const defaultDetailHref = (entryId: number) =>
  `${FINANCE_LIST_PATH}/${entryId}`;

function ClienteVinculoCell({
  e,
}: {
  e: Pick<EntryDTO, "clientId" | "clientName" | "id" | "type">;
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
  detailHref = defaultDetailHref,
}: {
  e: EntryDTO;
  indented?: boolean;
  togglePaid: (e: EntryDTO) => void;
  remove: (e: EntryDTO) => void;
  detailHref?: (entryId: number) => string;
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
            href={detailHref(e.id)}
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
  detailHref = defaultDetailHref,
}: {
  entry: EntryDTO;
  summary: InstallmentGroupSummary | undefined;
  expanded: boolean;
  loading: boolean;
  onToggle: () => void;
  detailHref?: (entryId: number) => string;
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
            href={detailHref(entry.id)}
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
