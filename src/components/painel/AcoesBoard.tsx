"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  CalendarDays,
  GripVertical,
  KanbanSquare,
  List,
  Loader2,
  Plus,
  Search,
  UserRound,
} from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import { Select } from "@/components/ui/Select";
import type {
  LegalActionDTO,
  LegalActionListResult,
  LegalActionStageDTO,
} from "@/lib/acoes/types";
import { formatDateBR } from "@/lib/datas";

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
const priorityClass: Record<string, string> = {
  baixa: "bg-gray-300",
  normal: "bg-blue-400",
  alta: "bg-orange-500",
  urgente: "bg-red-600",
};
const stageClass: Record<string, string> = {
  slate: "border-slate-300 bg-slate-50",
  blue: "border-blue-300 bg-blue-50",
  amber: "border-amber-300 bg-amber-50",
  violet: "border-violet-300 bg-violet-50",
  indigo: "border-indigo-300 bg-indigo-50",
  cyan: "border-cyan-300 bg-cyan-50",
  orange: "border-orange-300 bg-orange-50",
  green: "border-emerald-300 bg-emerald-50",
  red: "border-red-300 bg-red-50",
  rose: "border-rose-300 bg-rose-50",
  gray: "border-gray-300 bg-gray-50",
};

function ActionCard({ action }: { action: LegalActionDTO }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: `action-${action.id}`, data: action });
  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;
  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border border-gray-200 bg-white p-3 shadow-sm ${isDragging ? "opacity-50" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-600">
          {action.actionType}
        </span>
        <button
          type="button"
          {...listeners}
          {...attributes}
          className="cursor-grab rounded p-1 text-gray-400 hover:bg-gray-100"
          aria-label="Mover ação"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>
      <Link
        href={`/painel/acoes/${action.id}`}
        className="mt-2 block text-sm font-semibold text-gray-900 hover:text-primary"
      >
        {action.title}
      </Link>
      <p className="mt-1 truncate text-xs text-gray-500">
        {action.clientName}
        {action.company ? ` · ${action.company}` : ""}
      </p>
      <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
        <span
          className={`inline-flex items-center gap-1 ${action.isLate ? "font-semibold text-red-600" : ""}`}
        >
          {action.isLate ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <CalendarDays className="h-3.5 w-3.5" />
          )}
          {formatDateBR(action.dueDate, "Sem prazo")}
        </span>
        <span
          className={`h-2.5 w-2.5 rounded-full ${priorityClass[action.priority]}`}
          title={`Prioridade ${action.priority}`}
        />
      </div>
      {(action.responsibleName || action.processId) && (
        <div className="mt-2 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
          {action.responsibleName && (
            <span className="flex items-center gap-1 truncate">
              <UserRound className="h-3 w-3" /> {action.responsibleName}
            </span>
          )}
          {action.processId && (
            <Link
              href={`/painel/processos/${action.processId}`}
              className={`mt-0.5 block truncate hover:underline ${
                action.processNumber ? "text-primary-dark" : "text-rose-600"
              }`}
            >
              {action.processNumber
                ? `Processo ${action.processNumber}`
                : "Pré-processo — aguardando protocolo"}
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

function ActionColumn({
  stage,
  actions,
}: {
  stage: LegalActionStageDTO;
  actions: LegalActionDTO[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section
      ref={setNodeRef}
      className={`w-[285px] shrink-0 rounded-xl border-t-4 bg-gray-50 p-3 ${stageClass[stage.color] ?? stageClass.gray} ${isOver ? "ring-2 ring-primary/30" : ""}`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-800">{stage.name}</h2>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-500 shadow-sm">
          {actions.length}
        </span>
      </div>
      <div className="min-h-24 space-y-2">
        {actions.map((action) => (
          <ActionCard key={action.id} action={action} />
        ))}
        {actions.length === 0 && (
          <div className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-400">
            Solte uma ação aqui
          </div>
        )}
      </div>
    </section>
  );
}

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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/painel/acoes?${params}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível carregar as ações");
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const columns = useMemo(
    () =>
      (data?.stages ?? []).map((stage) => ({
        stage,
        actions: (data?.actions ?? []).filter(
          (action) => action.stage.id === stage.id,
        ),
      })),
    [data],
  );

  async function onDragEnd(event: DragEndEvent) {
    if (!event.over || !data) return;
    const action = event.active.data.current as LegalActionDTO | undefined;
    const nextStageId = Number(event.over.id);
    if (!action || action.stage.id === nextStageId) return;
    const stage = data.stages.find((item) => item.id === nextStageId);
    if (!stage) return;
    const previous = data;
    setData({
      ...data,
      actions: data.actions.map((item) =>
        item.id === action.id ? { ...item, stage } : item,
      ),
    });
    try {
      const response = await fetch(`/api/painel/acoes/${action.id}/mover`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stageId: nextStageId }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível mover a ação");
      setData((current) =>
        current
          ? {
              ...current,
              actions: current.actions.map((item) =>
                item.id === action.id ? result.action : item,
              ),
            }
          : current,
      );
    } catch (cause) {
      setData(previous);
      setError(
        cause instanceof Error ? cause.message : "Falha ao mover a ação",
      );
    }
  }

  const newHref = effectiveClientId
    ? `/painel/acoes/novo?clienteId=${effectiveClientId}`
    : "/painel/acoes/novo";
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="space-y-5">
      {!clientId && (
        <div className="flex flex-wrap items-start justify-end gap-3">
          <div className="flex gap-2">
            <div className="flex rounded-lg border border-gray-200 bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setView("kanban");
                  setPage(1);
                }}
                className={`rounded-md p-1.5 ${view === "kanban" ? "bg-primary text-white" : "text-gray-500"}`}
                aria-label="Visualização Kanban"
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
              >
                <List className="h-4 w-4" />
              </button>
            </div>
            <Link
              href={newHref}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              <Plus className="h-4 w-4" /> Nova ação
            </Link>
          </div>
        </div>
      )}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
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
      </div>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando ações…
        </div>
      ) : view === "kanban" ? (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-3">
            {columns.map(({ stage, actions }) => (
              <ActionColumn key={stage.id} stage={stage} actions={actions} />
            ))}
          </div>
        </DndContext>
      ) : data?.actions.length ? (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="min-w-[900px] w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  {[
                    "Ação",
                    "Cliente",
                    "Tipo",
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
