"use client";

/**
 * "Mudar de fluxo" no detalhe da ação. A etapa vai para a de mesma key no
 * fluxo novo; sem equivalente, o servidor responde 409 com as etapas do
 * destino e a pessoa escolhe. Tarefa de caso (workflow) não muda de fluxo.
 */

import { notifyDataChanged } from "@/lib/painel-events";
import { useEffect, useState } from "react";
import { Workflow } from "lucide-react";
import type {
  LegalActionDTO,
  LegalActionPipelineDTO,
  LegalActionStageDTO,
} from "@/lib/acoes/types";

export default function ActionPipelineSwitcher({
  action,
  onChanged,
}: {
  action: LegalActionDTO;
  onChanged: (action: LegalActionDTO) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pipelines, setPipelines] = useState<LegalActionPipelineDTO[]>([]);
  const [target, setTarget] = useState("");
  const [stages, setStages] = useState<LegalActionStageDTO[] | null>(null);
  const [stageId, setStageId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || pipelines.length) return;
    fetch("/api/painel/acoes/pipelines")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPipelines(d?.pipelines ?? []))
      .catch(() => {});
  }, [open, pipelines.length]);

  if (action.workflowInstanceId !== null) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/painel/acoes/${action.id}/pipeline`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pipelineId: Number(target),
          fromStageId: action.stage.id,
          ...(stageId ? { stageId: Number(stageId) } : {}),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 409 && result.needsStage) {
        setStages(result.stages ?? []);
        setError(result.error ?? "Escolha a etapa de destino.");
        return;
      }
      if (!response.ok) {
        throw new Error(result.error || "Não foi possível mudar o fluxo");
      }
      notifyDataChanged("acoes:fluxo");
      onChanged(result.action);
      setOpen(false);
      setTarget("");
      setStages(null);
      setStageId("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Erro ao mudar o fluxo",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-sm">
      <span className="inline-flex items-center gap-1.5 text-gray-600">
        <Workflow className="h-4 w-4 text-gray-400" />
        Fluxo:{" "}
        <strong className="text-gray-800">
          {action.pipeline?.name ?? "—"}
        </strong>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="ml-1 text-primary-dark underline-offset-2 hover:underline"
        >
          Mudar de fluxo
        </button>
      </span>
      {open && (
        <form
          onSubmit={submit}
          className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3"
        >
          <label className="text-xs text-gray-700">
            Novo fluxo
            <select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setStages(null);
                setStageId("");
                setError(null);
              }}
              className="mt-1 block rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm"
            >
              <option value="">Selecione…</option>
              {pipelines
                .filter((pipeline) => pipeline.id !== action.pipeline?.id)
                .map((pipeline) => (
                  <option key={pipeline.id} value={pipeline.id}>
                    {pipeline.name}
                  </option>
                ))}
            </select>
          </label>
          {stages && (
            <label className="text-xs text-gray-700">
              Etapa de destino
              <select
                value={stageId}
                onChange={(e) => setStageId(e.target.value)}
                className="mt-1 block rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">Selecione…</option>
                {stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="submit"
            disabled={busy || !target || (stages !== null && !stageId)}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            Mudar
          </button>
          {error && <p className="w-full text-xs text-rose-700">{error}</p>}
        </form>
      )}
    </div>
  );
}
