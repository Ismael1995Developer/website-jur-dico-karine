"use client";

/**
 * Configurações → Integrações → SIJ. Token (só "configurado ou não"), teste
 * de conexão, interruptores (automação geral e pausa da sincronização),
 * regras POR FLUXO (categoria → etapa + modo) e as últimas execuções.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Loader2 } from "lucide-react";
import { formatDateTimeBR } from "@/lib/datas";

interface Run {
  id: number;
  trigger: string;
  status: string;
  startedAt: string;
  fetched: number;
  created: number;
  linked: number;
  suggested: number;
  applied: number;
  errorMessage: string | null;
  triggeredBy: { name: string } | null;
}

type Mode = "OBSERVAR" | "SUGERIR" | "AUTOMATICO";

interface PipelineState {
  id: number;
  key: string;
  name: string;
  stages: Array<{ id: number; key: string; name: string; isClosing: boolean }>;
  rules: Array<{ category: string; targetStageId: number; mode: Mode }>;
}

interface SijState {
  configured: boolean;
  categories: Array<{ key: string; label: string }>;
  pipelines: PipelineState[];
  switches: { automationEnabled: boolean; syncPaused: boolean };
  runs: Run[];
}

type Draft = Record<string, { targetStageId: string; mode: Mode }>;

const RUN_STATUS: Record<string, { label: string; className: string }> = {
  OK: { label: "OK", className: "text-emerald-700" },
  PARTIAL: { label: "Parcial", className: "text-amber-700" },
  FAILED: { label: "Falhou", className: "text-rose-700" },
  RUNNING: { label: "Em andamento", className: "text-sky-700" },
};

const MODE_LABELS: Record<Mode, string> = {
  OBSERVAR: "Só observar",
  SUGERIR: "Sugerir",
  AUTOMATICO: "Mover sozinha",
};

const TERMINAL = ["CONCLUIDA", "CANCELADA"];

function draftOf(pipeline: PipelineState | undefined): Draft {
  const draft: Draft = {};
  for (const rule of pipeline?.rules ?? []) {
    draft[rule.category] = {
      targetStageId: String(rule.targetStageId),
      mode: rule.mode,
    };
  }
  return draft;
}

export default function SijSettingsCard() {
  const [state, setState] = useState<SijState | null>(null);
  const [pipelineId, setPipelineId] = useState("");
  const [draft, setDraft] = useState<Draft>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const load = useCallback(async (keepPipeline?: string) => {
    const res = await fetch("/api/painel/integracoes/sij", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const body = (await res.json()) as SijState;
    setState(body);
    const chosen =
      body.pipelines.find((p) => String(p.id) === keepPipeline) ??
      body.pipelines.find((p) => p.key === "GERAL") ??
      body.pipelines[0];
    setPipelineId(chosen ? String(chosen.id) : "");
    setDraft(draftOf(chosen));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pipeline = useMemo(
    () => state?.pipelines.find((p) => String(p.id) === pipelineId),
    [state, pipelineId],
  );

  async function test() {
    setTesting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/painel/integracoes/sij/teste", {
        method: "POST",
      });
      const body = await res.json();
      setMessage(
        body.ok
          ? {
              ok: true,
              text: `Conectado${body.officeName ? ` (${body.officeName})` : ""} — ${body.totalLast7Days} publicação(ões) nos últimos 7 dias.`,
            }
          : {
              ok: false,
              text: body.message ?? body.error ?? "Falha no teste.",
            },
      );
    } catch {
      setMessage({ ok: false, text: "Erro de rede no teste de conexão." });
    } finally {
      setTesting(false);
    }
  }

  async function toggle(patch: Partial<SijState["switches"]>) {
    setMessage(null);
    const res = await fetch("/api/painel/integracoes/sij", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage({ ok: false, text: body.error ?? "Não foi possível salvar." });
      return;
    }
    setState((current) =>
      current ? { ...current, switches: body.switches } : current,
    );
  }

  async function save() {
    if (!pipeline) return;
    setSaving(true);
    setMessage(null);
    try {
      const rules = Object.entries(draft)
        .filter(([, rule]) => rule.targetStageId)
        .map(([category, rule]) => ({
          category,
          targetStageId: Number(rule.targetStageId),
          mode: rule.mode,
        }));
      const res = await fetch("/api/painel/integracoes/sij", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineId: pipeline.id, rules }),
      });
      const body = await res.json();
      if (!res.ok) {
        setMessage({
          ok: false,
          text: body.error ?? "Não foi possível salvar.",
        });
        return;
      }
      setMessage({
        ok: true,
        text: `Regras de "${pipeline.name}" salvas. Valem para as próximas publicações vinculadas.`,
      });
      await load(String(pipeline.id));
    } finally {
      setSaving(false);
    }
  }

  if (!state) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="shrink-0 rounded-lg bg-indigo-100 p-2 text-indigo-700">
          <Inbox className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-gray-900">
            <strong className="font-semibold">
              SIJ — publicações e intimações
            </strong>
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            Importação automática 2x/dia (08h e 14h) para a caixa de publicações
            em Atualizações processuais. Token:{" "}
            {state.configured ? (
              <span className="text-emerald-700">configurado no servidor</span>
            ) : (
              <span className="text-rose-700">
                não configurado (variável SIJ_API_TOKEN)
              </span>
            )}
            .
          </p>
          <button
            type="button"
            onClick={test}
            disabled={testing || !state.configured}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {testing && <Loader2 className="h-4 w-4 animate-spin" />}
            Testar conexão
          </button>
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-gray-100 bg-gray-50 p-3">
        <label className="flex items-start gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={state.switches.automationEnabled}
            onChange={(event) =>
              void toggle({ automationEnabled: event.target.checked })
            }
            className="mt-0.5"
          />
          <span>
            Permitir que regras marcadas como &quot;Mover sozinha&quot; movam os
            cards
            <span className="block text-xs text-gray-500">
              Desligado: essas regras só sugerem. Ligado: movem na hora, com
              auditoria e botão &quot;Desfazer&quot; — nunca para etapa de
              encerramento, nunca para trás e nunca com publicação mais antiga
              que a última mudança do card.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={state.switches.syncPaused}
            onChange={(event) =>
              void toggle({ syncPaused: event.target.checked })
            }
            className="mt-0.5"
          />
          <span>
            Pausar a sincronização com o SIJ
            <span className="block text-xs text-gray-500">
              Cron e &quot;Sincronizar agora&quot; não buscam nada enquanto
              estiver pausado. O que já foi importado continua na caixa.
            </span>
          </span>
        </label>
      </div>

      <div>
        <p className="text-sm text-gray-900">
          <strong className="font-semibold">Regras por fluxo</strong>
        </p>
        <p className="mt-0.5 text-xs text-gray-500">
          Para cada categoria de publicação, a etapa de destino das ações DESTE
          fluxo e o que fazer: só observar (registra o que faria), sugerir
          (alguém aprova) ou mover sozinha.
        </p>
        <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
          Fluxo
          <select
            value={pipelineId}
            onChange={(event) => {
              setPipelineId(event.target.value);
              setDraft(
                draftOf(
                  state.pipelines.find(
                    (p) => String(p.id) === event.target.value,
                  ),
                ),
              );
            }}
            className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
          >
            {state.pipelines.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {pipeline && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-gray-500">
                <tr>
                  <th className="py-1 pr-3">Categoria</th>
                  <th className="py-1 pr-3">Etapa de destino</th>
                  <th className="py-1 pr-3">Modo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {state.categories.map((category) => {
                  const rule = draft[category.key] ?? {
                    targetStageId: "",
                    mode: "SUGERIR" as Mode,
                  };
                  const target = pipeline.stages.find(
                    (stage) => String(stage.id) === rule.targetStageId,
                  );
                  const closing =
                    !!target &&
                    (target.isClosing || TERMINAL.includes(target.key));
                  return (
                    <tr key={category.key}>
                      <td className="py-1 pr-3">{category.label}</td>
                      <td className="py-1 pr-3">
                        <select
                          value={rule.targetStageId}
                          aria-label={`Etapa para ${category.label}`}
                          onChange={(event) =>
                            setDraft((current) => ({
                              ...current,
                              [category.key]: {
                                ...rule,
                                targetStageId: event.target.value,
                              },
                            }))
                          }
                          className="w-48 rounded-lg border border-gray-200 px-2 py-1 text-xs"
                        >
                          <option value="">— sem regra —</option>
                          {pipeline.stages.map((stage) => (
                            <option key={stage.id} value={stage.id}>
                              {stage.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 pr-3">
                        <select
                          value={rule.mode}
                          disabled={!rule.targetStageId}
                          aria-label={`Modo para ${category.label}`}
                          onChange={(event) =>
                            setDraft((current) => ({
                              ...current,
                              [category.key]: {
                                ...rule,
                                mode: event.target.value as Mode,
                              },
                            }))
                          }
                          className="w-36 rounded-lg border border-gray-200 px-2 py-1 text-xs disabled:opacity-50"
                        >
                          {(Object.keys(MODE_LABELS) as Mode[]).map((mode) => (
                            <option
                              key={mode}
                              value={mode}
                              disabled={mode === "AUTOMATICO" && closing}
                            >
                              {MODE_LABELS[mode]}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <button
          type="button"
          onClick={save}
          disabled={saving || !pipeline}
          className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-sm text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar regras deste fluxo"}
        </button>
      </div>

      {message && (
        <p
          className={`text-xs ${message.ok ? "text-emerald-700" : "text-rose-700"}`}
        >
          {message.text}
        </p>
      )}

      <div>
        <p className="text-sm text-gray-900">
          <strong className="font-semibold">Últimas sincronizações</strong>
        </p>
        {state.runs.length === 0 ? (
          <p className="mt-1 text-xs text-gray-400">Nenhuma execução ainda.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-gray-500">
                <tr>
                  <th className="py-1 pr-3">Início</th>
                  <th className="py-1 pr-3">Origem</th>
                  <th className="py-1 pr-3">Situação</th>
                  <th className="py-1 pr-3">Lidas</th>
                  <th className="py-1 pr-3">Novas</th>
                  <th className="py-1 pr-3">Vinculadas</th>
                  <th className="py-1 pr-3">Sugestões</th>
                  <th className="py-1 pr-3">Movidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {state.runs.map((run) => {
                  const status = RUN_STATUS[run.status] ?? {
                    label: run.status,
                    className: "text-gray-600",
                  };
                  return (
                    <tr key={run.id} title={run.errorMessage ?? undefined}>
                      <td className="whitespace-nowrap py-1 pr-3">
                        {formatDateTimeBR(run.startedAt)}
                      </td>
                      <td className="py-1 pr-3">
                        {run.trigger === "CRON"
                          ? "Automática"
                          : `Manual${run.triggeredBy ? ` (${run.triggeredBy.name})` : ""}`}
                      </td>
                      <td className={`py-1 pr-3 ${status.className}`}>
                        {status.label}
                        {run.errorMessage ? " ⓘ" : ""}
                      </td>
                      <td className="py-1 pr-3">{run.fetched}</td>
                      <td className="py-1 pr-3">{run.created}</td>
                      <td className="py-1 pr-3">{run.linked}</td>
                      <td className="py-1 pr-3">{run.suggested}</td>
                      <td className="py-1 pr-3">{run.applied}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
