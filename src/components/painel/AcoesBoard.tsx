"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  KanbanSquare,
  List,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import type {
  LegalActionListResult,
  LegalActionPipelineDTO,
} from "@/lib/acoes/types";
import {
  ALL_PIPELINES,
  readPreferredArea,
  readPreferredPipelineKey,
  savePreferredArea,
  savePreferredPipelineKey,
} from "@/lib/acoes/pipeline-preference";
import { AREA_LABELS } from "@/lib/processos/labels";
import { formatDateBR } from "@/lib/datas";
import AcoesKanban from "./acoes/AcoesKanban";

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export default function AcoesBoard({ clientId }: { clientId?: number }) {
  const [data, setData] = useState<LegalActionListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [q, setQ] = useState("");
  const [selectedClient, setSelectedClient] = useState<ComboboxOption | null>(
    null,
  );
  const [stageId, setStageId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [priority, setPriority] = useState("");
  const [actionType, setActionType] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [creatingStage, setCreatingStage] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Pipeline (fluxo) exibido. "" = ainda carregando; ALL_PIPELINES = todas as
  // áreas (só visão lista: etapas de fluxos diferentes não se alinham).
  const [pipelines, setPipelines] = useState<LegalActionPipelineDTO[] | null>(
    null,
  );
  const [pipelineId, setPipelineId] = useState("");

  useEffect(() => {
    fetch("/api/painel/acoes/pipelines", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: LegalActionPipelineDTO[] = d?.pipelines ?? [];
        setPipelines(list);
        const preferred = readPreferredPipelineKey();
        if (preferred === ALL_PIPELINES) {
          setPipelineId(ALL_PIPELINES);
          setView("list");
          return;
        }
        // Fluxo lembrado > padrão da área lembrada (Processos/CRM) > Geral.
        const area = readPreferredArea();
        const chosen =
          list.find((p) => p.key === preferred) ??
          (area
            ? list.find((p) => p.area === area && p.isDefaultForArea)
            : undefined) ??
          list.find((p) => p.key === "GERAL") ??
          list[0];
        setPipelineId(chosen ? String(chosen.id) : ALL_PIPELINES);
      })
      .catch(() => {
        setPipelines([]);
        setPipelineId(ALL_PIPELINES);
      });
  }, []);

  const choosePipeline = (value: string) => {
    setPipelineId(value);
    setStageId("");
    setPage(1);
    if (value === ALL_PIPELINES) {
      setView("list");
      savePreferredPipelineKey(ALL_PIPELINES);
      return;
    }
    const pipeline = pipelines?.find((p) => String(p.id) === value);
    if (pipeline) {
      savePreferredPipelineKey(pipeline.key);
      if (pipeline.area) savePreferredArea(pipeline.area);
    }
  };
  const pipelineGroups = useMemo(() => {
    const groups = new Map<string, LegalActionPipelineDTO[]>();
    for (const pipeline of pipelines ?? []) {
      const label = pipeline.area
        ? (AREA_LABELS[pipeline.area] ?? pipeline.area)
        : "Geral";
      groups.set(label, [...(groups.get(label) ?? []), pipeline]);
    }
    return [...groups.entries()];
  }, [pipelines]);
  const allPipelines = pipelineId === ALL_PIPELINES;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCreatedFrom(params.get("createdFrom") ?? "");
    setCreatedTo(params.get("createdTo") ?? "");
    setDueFrom(params.get("dueFrom") ?? "");
    setDueTo(params.get("dueTo") ?? "");
    fetch("/api/painel/advogados")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsers(d?.users ?? []))
      .catch(() => {});
  }, []);

  const effectiveClientId = clientId ?? selectedClient?.id;
  const params = useMemo(() => {
    const value = new URLSearchParams({ view, page: String(page) });
    if (pipelineId && !allPipelines) value.set("pipelineId", pipelineId);
    if (q.trim()) value.set("q", q.trim());
    if (effectiveClientId) value.set("clientId", String(effectiveClientId));
    if (stageId) value.set("stageId", stageId);
    if (responsibleId) value.set("responsibleId", responsibleId);
    if (priority) value.set("priority", priority);
    if (actionType.trim()) value.set("actionType", actionType.trim());
    if (createdFrom) value.set("createdFrom", createdFrom);
    if (createdTo) value.set("createdTo", createdTo);
    if (dueFrom) value.set("dueFrom", dueFrom);
    if (dueTo) value.set("dueTo", dueTo);
    if (overdue) value.set("overdue", "true");
    return value;
  }, [
    actionType,
    allPipelines,
    pipelineId,
    createdFrom,
    createdTo,
    dueFrom,
    dueTo,
    effectiveClientId,
    overdue,
    page,
    priority,
    q,
    responsibleId,
    stageId,
    view,
  ]);

  // Só a resposta da ÚLTIMA busca vale: digitar no filtro dispara várias, e
  // uma lenta não pode sobrescrever o resultado do filtro atual.
  const requestSeq = useRef(0);
  const [dataView, setDataView] = useState<"kanban" | "list" | null>(null);
  const load = useCallback(async () => {
    // Sem o pipeline resolvido ainda, um quadro sem filtro misturaria fluxos.
    if (!pipelineId) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const response = await fetch(`/api/painel/acoes?${params}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar as ações");
      if (seq !== requestSeq.current) return;
      setError(null);
      setData(result);
      setDataView(params.get("view") === "list" ? "list" : "kanban");
    } catch (cause) {
      if (seq !== requestSeq.current) return;
      setError(cause instanceof Error ? cause.message : "Erro ao carregar");
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [params, pipelineId]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const reload = useCallback(() => {
    void load();
  }, [load]);
  const showError = useCallback((message: string | null) => {
    setError(message);
  }, []);

  const newHref = effectiveClientId
    ? `/painel/acoes/novo?clienteId=${effectiveClientId}`
    : "/painel/acoes/novo";
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  const kanban = view === "kanban";
  // Dados ainda da outra visualização (lista tem 20 itens por página): não
  // desenha um quadro pela metade enquanto o Kanban carrega.
  const ready = data !== null && dataView === view;
  const truncated =
    kanban && ready && data.total > data.actions.length
      ? data.total - data.actions.length
      : 0;
  const activeFilters = [
    q.trim(),
    selectedClient,
    actionType.trim(),
    stageId,
    responsibleId,
    priority,
    overdue,
    createdFrom,
    createdTo,
    dueFrom,
    dueTo,
  ].filter(Boolean).length;
  // Abaixo de lg os 7 filtros empilhados empurravam o quadro para fora da
  // tela: ficam recolhidos atrás de um botão (no desktop, sempre visíveis).
  const filtersCollapsed = !clientId && !filtersOpen;

  const pipelineSelect = (
    <label className="flex min-w-0 items-center gap-2 text-sm text-gray-600">
      <span className="shrink-0">Área / fluxo</span>
      <select
        value={pipelineId}
        onChange={(e) => choosePipeline(e.target.value)}
        disabled={!pipelines}
        aria-label="Área e pipeline exibidos"
        className="min-w-0 max-w-[16rem] rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        {!pipelines && <option value="">Carregando…</option>}
        <option value={ALL_PIPELINES}>Todas as áreas (lista)</option>
        {pipelineGroups.map(([label, items]) => (
          <optgroup key={label} label={label}>
            {items.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {pipeline.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );

  // `[flex-direction:column]` em vez de `flex-col` de propósito: o
  // globals.css força `height:auto !important` em `.flex.flex-col`, o que
  // anularia a altura do quadro (e a página voltaria a crescer com os cards).
  return (
    <div
      className={
        kanban
          ? clientId
            ? "flex gap-4 [flex-direction:column]"
            : // Página: o quadro ocupa o resto da janela (header de 4rem +
              // padding do <main>) e a página não rola por causa dos cards.
              "flex h-[calc(100dvh-6rem)] min-h-[480px] gap-4 [flex-direction:column] sm:h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-8rem)] lg:min-h-[560px]"
          : "space-y-5"
      }
    >
      {!clientId && (
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
          {pipelineSelect}
          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-lg border border-gray-200 bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setView("kanban");
                  setPage(1);
                }}
                disabled={allPipelines}
                title={
                  allPipelines
                    ? "Escolha uma área/fluxo para ver o quadro"
                    : undefined
                }
                className={`rounded-md p-1.5 disabled:opacity-40 ${view === "kanban" ? "bg-primary text-white" : "text-gray-500"}`}
                aria-label="Visualização Kanban"
                aria-pressed={view === "kanban"}
              >
                <KanbanSquare className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setView("list");
                  setPage(1);
                }}
                className={`rounded-md p-1.5 ${view === "list" ? "bg-primary text-white" : "text-gray-500"}`}
                aria-label="Visualização em lista"
                aria-pressed={view === "list"}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
            {kanban && data?.canManageStages && (
              <button
                type="button"
                onClick={() => setCreatingStage(true)}
                disabled={!ready}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:border-primary/40 hover:text-primary-dark disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Nova etapa
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              aria-controls="acoes-filtros"
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" /> Filtros
              {activeFilters > 0 && (
                <strong className="rounded-full bg-primary/10 px-1.5 text-xs text-primary-dark">
                  {activeFilters}
                </strong>
              )}
            </button>
            <Link
              href={newHref}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              <Plus className="h-4 w-4" /> Nova ação
            </Link>
          </div>
        </div>
      )}
      {clientId && <div className="shrink-0">{pipelineSelect}</div>}
      <div
        id="acoes-filtros"
        className={`shrink-0 rounded-xl border border-gray-200 bg-white p-3 sm:p-4 ${
          filtersCollapsed ? "hidden lg:block" : ""
        }`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <label className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cliente, empresa, processo ou título"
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
          <input
            value={actionType}
            onChange={(e) => {
              setActionType(e.target.value);
              setPage(1);
            }}
            placeholder="Tipo de ação"
            className={inputClass}
          />
          <Select
            value={stageId}
            onChange={(e) => {
              setStageId(e.target.value);
              setPage(1);
            }}
            aria-label="Etapa"
            placeholder="Todas as etapas"
          >
            {data?.stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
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
          <Select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
            aria-label="Prioridade"
            placeholder="Todas as prioridades"
          >
            <option value="baixa">Baixa</option>
            <option value="normal">Normal</option>
            <option value="alta">Alta</option>
            <option value="urgente">Urgente</option>
          </Select>
        </div>
        <label className="mt-3 inline-flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => {
              setOverdue(e.target.checked);
              setPage(1);
            }}
            className="rounded border-gray-300 text-primary focus:ring-primary"
          />{" "}
          Somente ações atrasadas
        </label>
        {loading && ready && (
          <span
            className="ml-3 inline-flex items-center gap-1 text-xs text-gray-400"
            role="status"
          >
            <Loader2 className="h-3 w-3 animate-spin" /> Atualizando…
          </span>
        )}
      </div>
      {error && (
        <div
          className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          role="alert"
        >
          {error}
        </div>
      )}
      {truncated > 0 && (
        <div className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          O quadro mostra {data!.actions.length} de {data!.total} ações. Use os
          filtros (ou a visualização em lista) para ver as outras {truncated}.
        </div>
      )}
      {!ready ? (
        error ? null : (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin" /> Carregando ações…
          </div>
        )
      ) : kanban ? (
        <div
          className={
            clientId
              ? "h-[70dvh] min-h-[420px]"
              : // Ocupa o que sobra abaixo da toolbar/filtros. Com os
                // filtros abertos no celular, não encolhe abaixo de 320px
                // (aí a página rola um pouco, o quadro continua usável).
                "min-h-[320px] flex-1 lg:min-h-0"
          }
        >
          <AcoesKanban
            data={data}
            setData={setData}
            canManageStages={Boolean(data.canManageStages)}
            onError={showError}
            onReload={reload}
            creatingStage={creatingStage}
            onCreatingStageChange={setCreatingStage}
          />
        </div>
      ) : data.actions.length ? (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="min-w-[900px] w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  {[
                    "Ação",
                    "Cliente",
                    "Tipo",
                    ...(allPipelines ? ["Fluxo"] : []),
                    "Etapa",
                    "Prazo",
                    "Responsável",
                    "Prioridade",
                    "Processo",
                  ].map((label) => (
                    <th key={label} className="px-4 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.actions.map((action) => (
                  <tr key={action.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium">
                      <Link
                        href={`/painel/acoes/${action.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {action.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{action.clientName}</td>
                    <td className="px-4 py-3">{action.actionType}</td>
                    {allPipelines && (
                      <td className="px-4 py-3">
                        {action.pipeline?.name ?? "—"}
                      </td>
                    )}
                    <td className="px-4 py-3">{action.stage.name}</td>
                    <td
                      className={`px-4 py-3 ${action.isLate ? "font-semibold text-red-600" : ""}`}
                    >
                      {formatDateBR(action.dueDate, "Sem prazo")}
                    </td>
                    <td className="px-4 py-3">
                      {action.responsibleName || "—"}
                    </td>
                    <td className="px-4 py-3 capitalize">{action.priority}</td>
                    <td className="px-4 py-3">{action.processNumber || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between text-sm text-gray-500">
            <span>
              {data.total} ações · página {data.page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <p className="text-sm text-gray-500">Nenhuma ação encontrada.</p>
          <Link
            href={newHref}
            className="mt-2 inline-block text-sm font-medium text-primary-dark hover:underline"
          >
            Criar ação
          </Link>
        </div>
      )}
    </div>
  );
}
