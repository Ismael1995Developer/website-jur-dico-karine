"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  FileText,
  Loader2,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import type { LegalActionDTO } from "@/lib/acoes/types";
import { formatDateBR, formatDateTimeBR } from "@/lib/datas";
import ActionPipelineSwitcher from "./acoes/ActionPipelineSwitcher";

export default function AcaoDetail({ actionId }: { actionId: number }) {
  const router = useRouter();
  const [action, setAction] = useState<LegalActionDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/painel/acoes/${actionId}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Ação não encontrada");
      setAction(result.action);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, [actionId]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleChecklist(index: number) {
    if (!action) return;
    const checklist = action.checklist.map((item, itemIndex) => ({
      id: item.id,
      title: item.title,
      completed: itemIndex === index ? !item.completed : item.completed,
    }));
    setBusy(true);
    try {
      const response = await fetch(`/api/painel/acoes/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checklist }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Não foi possível atualizar o checklist",
        );
      setAction(result.action);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao atualizar");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!action || !confirm(`Excluir a ação "${action.title}"?`)) return;
    setBusy(true);
    const response = await fetch(`/api/painel/acoes/${actionId}`, {
      method: "DELETE",
    });
    if (response.ok) {
      router.push("/painel/acoes");
      router.refresh();
      return;
    }
    const result = await response.json().catch(() => ({}));
    setError(result.error || "Apenas administradores podem excluir ações");
    setBusy(false);
  }

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando ação…
      </div>
    );
  if (!action)
    return (
      <div className="py-20 text-center text-sm text-gray-500">
        {error || "Ação não encontrada"}
      </div>
    );
  const checklistDone = action.checklist.filter(
    (item) => item.completed,
  ).length;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link
        href="/painel/acoes"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="h-4 w-4" /> Ações
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary-dark">
              {action.stage.name}
            </span>
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium capitalize text-gray-600">
              Prioridade {action.priority}
            </span>
            {action.isLate && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                <AlertTriangle className="h-3.5 w-3.5" /> Atrasada
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-gray-900">{action.title}</h1>
          <p className="text-sm text-gray-500">{action.actionType}</p>
          <div className="mt-2">
            <ActionPipelineSwitcher action={action} onChanged={setAction} />
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/painel/acoes/${actionId}/editar`}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Pencil className="h-4 w-4" /> Editar
          </Link>
          <button
            disabled={busy}
            onClick={remove}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" /> Excluir
          </button>
        </div>
      </div>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 lg:col-span-2">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
              Descrição
            </h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700">
              {action.description || "Nenhuma descrição registrada."}
            </p>
          </div>
          {action.notes && (
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
                Observações
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700">
                {action.notes}
              </p>
            </div>
          )}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Checklist</h2>
              <span className="text-xs text-gray-500">
                {checklistDone}/{action.checklist.length} concluídos
              </span>
            </div>
            <div className="space-y-2">
              {action.checklist.map((item, index) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-100 p-3 hover:bg-gray-50"
                >
                  <input
                    disabled={busy}
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => toggleChecklist(index)}
                    className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  <span
                    className={`text-sm ${item.completed ? "text-gray-400 line-through" : "text-gray-700"}`}
                  >
                    {item.title}
                  </span>
                </label>
              ))}
              {action.checklist.length === 0 && (
                <p className="text-sm text-gray-400">Nenhum item cadastrado.</p>
              )}
            </div>
          </div>
          {action.documents.length > 0 && (
            <div>
              <h2 className="mb-3 font-semibold text-gray-900">
                Documentos vinculados
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {action.documents.map((document) => (
                  <div
                    key={document.id}
                    className="flex items-center gap-2 rounded-lg border border-gray-100 p-3 text-sm text-gray-700"
                  >
                    <FileText className="h-4 w-4 text-primary" />{" "}
                    {document.title}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
        <aside className="space-y-4">
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="mb-4 font-semibold text-gray-900">
              Vínculos e prazos
            </h2>
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-xs uppercase text-gray-400">Cliente</dt>
                <dd className="mt-1 font-medium">
                  <Link
                    href={`/painel/clientes/${action.clientId}?tab=acoes`}
                    className="text-primary-dark hover:underline"
                  >
                    {action.clientName}
                  </Link>
                </dd>
                {action.company && (
                  <dd className="text-gray-500">{action.company}</dd>
                )}
              </div>
              <div>
                <dt className="text-xs uppercase text-gray-400">Processo</dt>
                <dd className="mt-1">
                  {action.processId ? (
                    <Link
                      href={`/painel/processos/${action.processId}`}
                      className="text-primary-dark hover:underline"
                    >
                      {action.processNumber}
                    </Link>
                  ) : (
                    "Sem vínculo"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-gray-400">Responsável</dt>
                <dd className="mt-1 flex items-center gap-1">
                  <UserRound className="h-4 w-4 text-gray-400" />{" "}
                  {action.responsibleName || "Não definido"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-gray-400">Prazo</dt>
                <dd
                  className={`mt-1 flex items-center gap-1 ${action.isLate ? "font-semibold text-red-600" : ""}`}
                >
                  <CalendarDays className="h-4 w-4" />{" "}
                  {formatDateBR(action.dueDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-gray-400">
                  Contrato assinado em
                </dt>
                <dd className="mt-1">
                  {formatDateBR(action.contractSignedAt)}
                </dd>
              </div>
            </dl>
          </section>
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 font-semibold text-gray-900">
              Histórico de etapas
            </h2>
            <div className="space-y-3">
              {action.history?.map((item) => (
                <div
                  key={item.id}
                  className="relative border-l-2 border-primary/20 pl-3"
                >
                  <p className="text-sm text-gray-700">
                    {item.fromStage ? `${item.fromStage} → ` : ""}
                    <strong>{item.toStage}</strong>
                  </p>
                  <p className="text-xs text-gray-400">
                    {formatDateTimeBR(item.createdAt)}
                    {item.changedBy ? ` · ${item.changedBy}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs text-gray-500">
        <span>Criada em {formatDateTimeBR(action.createdAt)}</span>
        <span className="text-right">
          Atualizada em {formatDateTimeBR(action.updatedAt)}
        </span>
      </div>
    </div>
  );
}
