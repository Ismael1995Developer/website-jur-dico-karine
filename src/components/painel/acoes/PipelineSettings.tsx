"use client";

/**
 * Configurações → Fluxos por área: pipelines do Kanban de Ações (criar,
 * renomear, padrão da área, arquivar) e a DISTRIBUIÇÃO das ações existentes
 * (prévia → confirmar → desfazer). Só Admin (rotas com requireAdmin).
 */

import { notifyDataChanged } from "@/lib/painel-events";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import type { LegalActionPipelineDTO } from "@/lib/acoes/types";
import { PIPELINE_KIND_LABELS, type PipelineKind } from "@/lib/acoes/pipelines";
import { AREA_LABELS } from "@/lib/processos/labels";
import { formatDateTimeBR } from "@/lib/datas";
import type { DistributionPlan } from "@/lib/acoes/pipeline-distribution";

const AREAS = ["trabalhista", "previdenciario", "familia", "civil", "criminal"];

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return (body?.error as string) ?? fallback;
}

export default function PipelineSettings() {
  const [pipelines, setPipelines] = useState<LegalActionPipelineDTO[] | null>(
    null,
  );
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState<PipelineKind>("JUDICIAL");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/painel/acoes/pipelines?all=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPipelines(d?.pipelines ?? []))
      .catch(() => setPipelines([]));
  }, []);
  useEffect(() => load(), [load]);

  async function patch(pipeline: LegalActionPipelineDTO, body: object) {
    setMessage(null);
    const response = await fetch(`/api/painel/acoes/pipelines/${pipeline.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setMessage({
        ok: false,
        text: await readError(response, "Não foi possível salvar o fluxo."),
      });
    }
    load();
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/painel/acoes/pipelines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), area: area || null, kind }),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage({
        ok: false,
        text: await readError(response, "Não foi possível criar o fluxo."),
      });
      return;
    }
    setName("");
    setMessage({
      ok: true,
      text: 'Fluxo criado com Entrada, Encerrado e Cancelada. Adicione as etapas em "Etapas das ações".',
    });
    load();
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-900">
          <strong className="font-semibold">Fluxos (pipelines) por área</strong>
        </p>
        <p className="mt-0.5 text-xs text-gray-500">
          Cada área tem um ou mais fluxos com etapas próprias. O padrão da área
          recebe as ações novas daquela área (pelo processo ou pelo tipo da
          ação).
        </p>
        {pipelines === null ? (
          <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : (
          <ul className="my-3 divide-y divide-gray-100">
            {pipelines.map((pipeline) => (
              <li
                key={pipeline.id}
                className="flex flex-wrap items-center gap-2 py-2 text-sm"
              >
                <input
                  defaultValue={pipeline.name}
                  onBlur={(event) =>
                    event.target.value.trim() !== pipeline.name &&
                    patch(pipeline, { name: event.target.value.trim() })
                  }
                  className="min-w-0 flex-1 rounded-lg border border-gray-200 px-2 py-1"
                  aria-label={`Nome do fluxo ${pipeline.name}`}
                />
                <span className="text-xs text-gray-500">
                  {pipeline.area
                    ? (AREA_LABELS[pipeline.area] ?? pipeline.area)
                    : "Geral"}{" "}
                  ·{" "}
                  {PIPELINE_KIND_LABELS[pipeline.kind as PipelineKind] ??
                    pipeline.kind}{" "}
                  · {pipeline.openActionCount ?? 0} em andamento
                </span>
                {pipeline.area && pipeline.active && (
                  <label className="inline-flex items-center gap-1 text-xs text-gray-600">
                    <input
                      type="checkbox"
                      checked={pipeline.isDefaultForArea}
                      onChange={(event) =>
                        patch(pipeline, {
                          isDefaultForArea: event.target.checked,
                        })
                      }
                    />
                    Padrão da área
                  </label>
                )}
                {pipeline.key !== "GERAL" && (
                  <button
                    type="button"
                    onClick={() =>
                      patch(pipeline, { active: !pipeline.active })
                    }
                    className="rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
                  >
                    {pipeline.active ? "Arquivar" : "Reativar"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={create} className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-gray-700">
            Novo fluxo
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Trabalhista — Execução"
              className="mt-1 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-gray-700">
            Área
            <select
              value={area}
              onChange={(event) => setArea(event.target.value)}
              className="mt-1 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            >
              <option value="">Sem área (geral)</option>
              {AREAS.map((slug) => (
                <option key={slug} value={slug}>
                  {AREA_LABELS[slug] ?? slug}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-700">
            Tipo
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as PipelineKind)}
              className="mt-1 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
            >
              <option value="JUDICIAL">Judicial</option>
              <option value="ADMINISTRATIVO">Administrativo</option>
              <option value="PRE_PROCESSUAL">Pré-processual</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={busy || name.trim().length < 2}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            Criar fluxo
          </button>
        </form>
        {message && (
          <p
            className={`mt-2 text-xs ${message.ok ? "text-emerald-700" : "text-rose-700"}`}
          >
            {message.text}
          </p>
        )}
      </section>
      <DistributionPanel onApplied={load} />
    </div>
  );
}

function DistributionPanel({ onApplied }: { onApplied: () => void }) {
  const [plan, setPlan] = useState<DistributionPlan | null>(null);
  const [batches, setBatches] = useState<
    { batchId: string; createdAt: string; moved: number }[]
  >([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  /** `keepMessage`: recarga depois de aplicar/desfazer — o resultado da
   * operação continua visível. */
  async function preview(keepMessage = false) {
    setLoading(true);
    if (!keepMessage) setMessage(null);
    try {
      const response = await fetch("/api/painel/acoes/pipelines/distribuir", {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error(await readError(response, "Falha na prévia"));
      const body = await response.json();
      setPlan(body.plan);
      setBatches(body.batches ?? []);
      setSelected(
        new Set(
          (body.plan as DistributionPlan).items
            .filter((item) => item.toStage)
            .map((item) => item.actionId),
        ),
      );
    } catch (cause) {
      setMessage({
        ok: false,
        text: cause instanceof Error ? cause.message : "Falha na prévia",
      });
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    if (!selected.size) return;
    if (!confirm(`Mover ${selected.size} ação(ões) para os fluxos por área?`))
      return;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/painel/acoes/pipelines/distribuir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionIds: [...selected] }),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage({
        ok: false,
        text: await readError(response, "Falha ao distribuir"),
      });
      return;
    }
    const { result } = await response.json();
    notifyDataChanged("acoes:distribuir");
    setMessage({
      ok: true,
      text: `${result.moved} ação(ões) distribuída(s).${result.skipped ? ` ${result.skipped} mudaram desde a prévia e ficaram onde estavam.` : ""}`,
    });
    onApplied();
    void preview(true);
  }

  async function undo(batchId: string) {
    if (
      !confirm(
        "Desfazer esta distribuição? Ações movidas depois dela não voltam.",
      )
    )
      return;
    setBusy(true);
    const response = await fetch(
      "/api/painel/acoes/pipelines/distribuir/desfazer",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
      },
    );
    setBusy(false);
    if (!response.ok) {
      setMessage({
        ok: false,
        text: await readError(response, "Falha ao desfazer"),
      });
      return;
    }
    const { result } = await response.json();
    setMessage({
      ok: true,
      text: `${result.reverted} ação(ões) voltaram ao Geral.${result.skipped ? ` ${result.skipped} já tinham sido movidas e ficaram.` : ""}`,
    });
    onApplied();
    void preview(true);
  }

  const items = useMemo(() => {
    const list = plan?.items ?? [];
    return showAll ? list : list.slice(0, 50);
  }, [plan, showAll]);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-sm text-gray-900">
        <strong className="font-semibold">
          Distribuir ações existentes por área
        </strong>
      </p>
      <p className="mt-0.5 text-xs text-gray-500">
        As ações de hoje estão no fluxo Geral. A prévia mostra para onde cada
        uma iria (área do processo, senão do tipo da ação) — nada muda até você
        confirmar, e o lote pode ser desfeito.
      </p>
      <button
        type="button"
        onClick={() => void preview()}
        disabled={loading}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {plan ? "Atualizar prévia" : "Ver prévia"}
      </button>

      {plan && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-gray-700">
            {plan.summary.total} ação(ões) no Geral · {plan.summary.toMove}{" "}
            podem ir para um fluxo de área · {plan.summary.staying} ficam no
            Geral.
            {plan.summary.byPipeline.length > 0 && (
              <>
                {" "}
                Destinos:{" "}
                {plan.summary.byPipeline
                  .map((entry) => `${entry.name} (${entry.count})`)
                  .join(", ")}
                .
              </>
            )}
          </p>
          <div className="max-h-96 overflow-auto rounded-lg border border-gray-100">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-2 py-1.5" />
                  <th className="px-2 py-1.5">Ação</th>
                  <th className="px-2 py-1.5">Etapa atual</th>
                  <th className="px-2 py-1.5">Destino</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {items.map((item) => (
                  <tr key={item.actionId}>
                    <td className="px-2 py-1.5">
                      {item.toStage && (
                        <input
                          type="checkbox"
                          checked={selected.has(item.actionId)}
                          onChange={(event) =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(item.actionId);
                              else next.delete(item.actionId);
                              return next;
                            })
                          }
                          aria-label={`Incluir ${item.title}`}
                        />
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      {item.title}
                      <span className="text-gray-400">
                        {" "}
                        · {item.clientName}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">{item.fromStage.name}</td>
                    <td className="px-2 py-1.5">
                      {item.toStage ? (
                        <>
                          {item.toPipeline?.name} → {item.toStage.name}
                          <span className="text-gray-400">
                            {" "}
                            (área pelo{" "}
                            {item.areaSource === "PROCESSO"
                              ? "processo"
                              : "tipo"}
                            )
                          </span>
                        </>
                      ) : (
                        <span className="text-gray-400">
                          Fica no Geral — {item.reason}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {plan.items.length > 50 && !showAll && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="text-xs text-primary-dark underline-offset-2 hover:underline"
            >
              Mostrar todas as {plan.items.length}
            </button>
          )}
          <div>
            <button
              type="button"
              onClick={apply}
              disabled={busy || selected.size === 0}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white disabled:opacity-50"
            >
              Distribuir {selected.size} ação(ões)
            </button>
          </div>
        </div>
      )}

      {batches.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-gray-500">Distribuições recentes</p>
          <ul className="mt-1 space-y-1 text-xs text-gray-700">
            {batches.map((batch) => (
              <li key={batch.batchId} className="flex items-center gap-2">
                {formatDateTimeBR(batch.createdAt)} · {batch.moved} ação(ões)
                <button
                  type="button"
                  onClick={() => undo(batch.batchId)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Desfazer
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {message && (
        <p
          className={`mt-2 text-xs ${message.ok ? "text-emerald-700" : "text-rose-700"}`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
