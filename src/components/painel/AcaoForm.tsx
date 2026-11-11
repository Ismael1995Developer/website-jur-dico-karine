"use client";

import { notifyDataChanged } from "@/lib/painel-events";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { EntityCombobox, type ComboboxOption } from "./agenda/EntityCombobox";
import { fetchClientOptions } from "./agenda/pickers";
import {
  createLegalActionSchema,
  updateLegalActionSchema,
} from "@/lib/acoes/validation";
import type { LegalActionDTO, LegalActionStageDTO } from "@/lib/acoes/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/Select";
import { BrDateInput } from "@/components/ui/BrDateInput";
import {
  ACTION_TYPE_GROUPS,
  isListedActionType,
} from "@/lib/acoes/action-types";

const OTHER_ACTION_TYPE = "__outro__";

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
// `id` presente = item já salvo (atualizado no lugar, mantendo o id).
type ChecklistDraft = { id?: number; title: string; completed: boolean };

function isoInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

export default function AcaoForm({
  actionId,
  initialClientId,
}: {
  actionId?: number;
  initialClientId?: number;
}) {
  const router = useRouter();
  const editing = actionId != null;
  const [loading, setLoading] = useState(editing);
  const [client, setClient] = useState<ComboboxOption | null>(null);
  const [title, setTitle] = useState("");
  const [actionType, setActionType] = useState("");
  // "Outro tipo": texto livre (também para tipos antigos fora da lista).
  const [customActionType, setCustomActionType] = useState(false);
  const [contractSignedAt, setContractSignedAt] = useState("");
  const [processId, setProcessId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [priority, setPriority] = useState("normal");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [stageId, setStageId] = useState("");
  const [checklist, setChecklist] = useState<ChecklistDraft[]>([]);
  // Remoção de item salvo é explícita no PATCH (nunca inferida pela ausência).
  const [removedChecklistIds, setRemovedChecklistIds] = useState<number[]>([]);
  const [documentIds, setDocumentIds] = useState<number[]>([]);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [stages, setStages] = useState<LegalActionStageDTO[]>([]);
  // Fluxo da ação nova: "" = automático (área do processo / tipo da ação,
  // resolvido no servidor); com fluxo escolhido, a etapa é dele.
  const [pipelines, setPipelines] = useState<
    { id: number; name: string; area: string | null }[]
  >([]);
  const [pipelineId, setPipelineId] = useState("");
  const [processes, setProcesses] = useState<
    { id: number; processNumber: string }[]
  >([]);
  const [documents, setDocuments] = useState<{ id: number; title: string }[]>(
    [],
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/painel/advogados").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/painel/acoes/pipelines").then((r) =>
        r.ok ? r.json() : null,
      ),
    ])
      .then(([usersResult, pipelinesResult]) => {
        setUsers(usersResult?.users ?? []);
        setPipelines(pipelinesResult?.pipelines ?? []);
      })
      .catch(() => {});
  }, []);

  // Etapas do fluxo escolhido (só na criação). Automático = sem etapa: o
  // servidor usa a entrada (NOVA) do fluxo da área.
  useEffect(() => {
    if (editing) return;
    if (!pipelineId) {
      setStages([]);
      setStageId("");
      return;
    }
    fetch(`/api/painel/acoes/etapas?pipelineId=${pipelineId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((result) => {
        const activeStages: LegalActionStageDTO[] = (
          result?.stages ?? []
        ).filter((stage: LegalActionStageDTO) => stage.active);
        setStages(activeStages);
        const initial =
          activeStages.find((stage) => stage.key === "NOVA") ?? activeStages[0];
        setStageId(initial ? String(initial.id) : "");
      })
      .catch(() => {});
  }, [editing, pipelineId]);

  useEffect(() => {
    if (!initialClientId || editing) return;
    fetch(`/api/painel/clientes/${initialClientId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (d) =>
          d?.client &&
          setClient({
            id: d.client.id,
            label: d.client.name,
            sublabel: d.client.company,
          }),
      )
      .catch(() => {});
  }, [editing, initialClientId]);

  useEffect(() => {
    if (!editing) {
      setLoading(false);
      return;
    }
    fetch(`/api/painel/acoes/${actionId}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Ação não encontrada");
        const action = result.action as LegalActionDTO;
        setClient({
          id: action.clientId,
          label: action.clientName,
          sublabel: action.company,
        });
        setTitle(action.title);
        setActionType(action.actionType);
        setCustomActionType(!isListedActionType(action.actionType));
        setContractSignedAt(isoInput(action.contractSignedAt));
        setProcessId(action.processId ? String(action.processId) : "");
        setResponsibleId(
          action.responsibleId ? String(action.responsibleId) : "",
        );
        setPriority(action.priority);
        setDueDate(isoInput(action.dueDate));
        setDescription(action.description ?? "");
        setNotes(action.notes ?? "");
        setStageId(String(action.stage.id));
        setChecklist(
          action.checklist.map(({ id, title, completed }) => ({
            id,
            title,
            completed,
          })),
        );
        setDocumentIds(action.documents.map((document) => document.id));
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Erro ao carregar"),
      )
      .finally(() => setLoading(false));
  }, [actionId, editing]);

  useEffect(() => {
    setProcesses([]);
    setDocuments([]);
    if (!client) {
      setProcessId("");
      setDocumentIds([]);
      return;
    }
    Promise.all([
      fetch(`/api/painel/processos?clientId=${client.id}`).then((r) =>
        r.ok ? r.json() : null,
      ),
      fetch(`/api/painel/documentos?clientId=${client.id}`).then((r) =>
        r.ok ? r.json() : null,
      ),
    ])
      .then(([processResult, documentResult]) => {
        setProcesses(processResult?.processes ?? []);
        setDocuments(
          (documentResult?.documents ?? documentResult?.docs ?? []).map(
            (document: { id: number; title: string }) => ({
              id: document.id,
              title: document.title,
            }),
          ),
        );
      })
      .catch(() => {});
  }, [client]);

  function changeChecklist(index: number, patch: Partial<ChecklistDraft>) {
    setChecklist((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const payload = {
      title,
      actionType,
      clientId: client?.id,
      processId,
      responsibleId,
      stageId,
      ...(editing ? {} : { pipelineId }),
      priority,
      contractSignedAt,
      dueDate,
      description,
      notes,
      // Linha nova em branco é descartada; item já salvo com título apagado
      // segue no payload e cai na validação ("Descreva o item") — para tirar
      // um item salvo, use o botão remover.
      checklist: checklist.filter(
        (item) => item.id != null || item.title.trim(),
      ),
      ...(editing && { checklistRemovedIds: removedChecklistIds }),
      documentIds,
    };
    const parsed = (
      editing ? updateLegalActionSchema : createLegalActionSchema
    ).safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Revise os campos");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(
        editing ? `/api/painel/acoes/${actionId}` : "/api/painel/acoes",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Não foi possível salvar a ação");
      notifyDataChanged("acoes:salvar");
      router.push(`/painel/acoes/${result.action.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando ação…
      </div>
    );

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {editing ? "Editar ação" : "Nova ação"}
          </h1>
          <p className="text-sm text-gray-500">
            Dados operacionais, prazo e vínculos jurídicos.
          </p>
        </div>
        <Link
          href={editing ? `/painel/acoes/${actionId}` : "/painel/acoes"}
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
      </div>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <section className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium">
            Título da ação *
          </span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={180}
            className={inputClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Tipo da ação *</span>
          <Select
            value={customActionType ? OTHER_ACTION_TYPE : actionType}
            onChange={(e) => {
              const next = e.target.value;
              if (next === OTHER_ACTION_TYPE) {
                setCustomActionType(true);
                if (isListedActionType(actionType)) setActionType("");
              } else {
                setCustomActionType(false);
                setActionType(next);
              }
            }}
            placeholder="Selecione o tipo da ação"
          >
            {ACTION_TYPE_GROUPS.map((group) => (
              <optgroup key={group.area} label={group.area}>
                {group.types.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={OTHER_ACTION_TYPE}>Outro tipo (digitar)…</option>
          </Select>
          {customActionType && (
            <input
              value={actionType}
              onChange={(e) => setActionType(e.target.value)}
              placeholder="Descreva o tipo da ação"
              aria-label="Outro tipo da ação"
              maxLength={80}
              autoFocus={!editing}
              className={`${inputClass} mt-2`}
            />
          )}
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">
            Data de assinatura do contrato
          </span>
          <BrDateInput
            value={contractSignedAt}
            onChange={(value) => setContractSignedAt(value)}
            className={inputClass}
            withCalendar
          />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium">Cliente *</span>
          <EntityCombobox
            value={client}
            onChange={setClient}
            fetchOptions={fetchClientOptions}
            placeholder="Buscar cliente"
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Empresa</span>
          <input
            readOnly
            value={client?.sublabel || "Preenchida pelo cadastro do cliente"}
            className={`${inputClass} bg-gray-50 text-gray-500`}
          />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">
            Processo vinculado
          </span>
          <Select
            value={processId}
            onChange={(e) => setProcessId(e.target.value)}
            placeholder="Sem processo"
          >
            {processes.map((process) => (
              <option key={process.id} value={process.id}>
                {process.processNumber}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Responsável</span>
          <Select
            value={responsibleId}
            onChange={(e) => setResponsibleId(e.target.value)}
            placeholder="Sem responsável"
          >
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </label>
        {!editing && (
          <label>
            <span className="mb-1 block text-sm font-medium">Fluxo</span>
            <Select
              value={pipelineId}
              onChange={(e) => setPipelineId(e.target.value)}
              placeholder=""
            >
              <option value="">Automático (pela área)</option>
              {pipelines.map((pipeline) => (
                <option key={pipeline.id} value={pipeline.id}>
                  {pipeline.name}
                </option>
              ))}
            </Select>
            <span className="mt-1 block text-xs text-gray-500">
              Automático: área do processo vinculado ou do tipo da ação.
            </span>
          </label>
        )}
        {!editing && pipelineId && (
          <label>
            <span className="mb-1 block text-sm font-medium">
              Etapa inicial
            </span>
            <Select
              value={stageId}
              onChange={(e) => setStageId(e.target.value)}
              placeholder=""
            >
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        <label>
          <span className="mb-1 block text-sm font-medium">Prioridade</span>
          <Select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            placeholder=""
          >
            <option value="baixa">Baixa</option>
            <option value="normal">Normal</option>
            <option value="alta">Alta</option>
            <option value="urgente">Urgente</option>
          </Select>
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Prazo</span>
          <BrDateInput
            value={dueDate}
            onChange={(value) => setDueDate(value)}
            className={inputClass}
            withCalendar
          />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium">Descrição</span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={4000}
            className={inputClass}
          />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium">Observações</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
            className={inputClass}
          />
        </label>
      </section>
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">Checklist</h2>
            <p className="text-xs text-gray-500">
              Itens necessários para concluir a ação.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setChecklist((items) => [
                ...items,
                { title: "", completed: false },
              ])
            }
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-dark"
          >
            <Plus className="h-4 w-4" /> Adicionar item
          </button>
        </div>
        <div className="space-y-2">
          {checklist.map((item, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={item.completed}
                onChange={(e) =>
                  changeChecklist(index, { completed: e.target.checked })
                }
                className="rounded border-gray-300 text-primary focus:ring-primary"
              />
              <input
                value={item.title}
                onChange={(e) =>
                  changeChecklist(index, { title: e.target.value })
                }
                placeholder="Descreva o item"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => {
                  const removedId = item.id;
                  if (removedId != null) {
                    setRemovedChecklistIds((ids) => [...ids, removedId]);
                  }
                  setChecklist((items) =>
                    items.filter((_, itemIndex) => itemIndex !== index),
                  );
                }}
                aria-label="Remover item"
                className="rounded p-2 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {checklist.length === 0 && (
            <p className="text-sm text-gray-400">Nenhum item adicionado.</p>
          )}
        </div>
      </section>
      {documents.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="font-semibold text-gray-900">Documentos vinculados</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {documents.map((document) => (
              <label
                key={document.id}
                className="flex items-center gap-2 rounded-lg border border-gray-100 p-3 text-sm text-gray-700"
              >
                <input
                  type="checkbox"
                  checked={documentIds.includes(document.id)}
                  onChange={(e) =>
                    setDocumentIds((ids) =>
                      e.target.checked
                        ? [...ids, document.id]
                        : ids.filter((id) => id !== document.id),
                    )
                  }
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />{" "}
                {document.title}
              </label>
            ))}
          </div>
        </section>
      )}
      <div className="flex justify-end">
        <Button
          type="submit"
          loading={submitting}
          leftIcon={<Save className="h-4 w-4" />}
        >
          {editing ? "Salvar alterações" : "Criar ação"}
        </Button>
      </div>
    </form>
  );
}
