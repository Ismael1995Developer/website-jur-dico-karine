"use client";

/**
 * Configurações → Integrações → SIJ. Mostra se o token está configurado no
 * servidor (nunca o valor), testa a conexão, edita o mapa
 * "categoria da publicação → etapa do Kanban" e lista as últimas execuções.
 */

import { useCallback, useEffect, useState } from "react";
import { Inbox, Loader2 } from "lucide-react";
import { formatDateTimeBR } from "@/lib/datas";

interface Run {
  id: number;
  trigger: string;
  status: string;
  startedAt: string;
  windowFrom: string | null;
  windowTo: string | null;
  fetched: number;
  created: number;
  linked: number;
  suggested: number;
  errorMessage: string | null;
  triggeredBy: { name: string } | null;
}

interface SijState {
  configured: boolean;
  categories: Array<{ key: string; label: string }>;
  stages: Array<{ key: string; name: string }>;
  rules: Record<string, string>;
  runs: Run[];
}

const RUN_STATUS: Record<string, { label: string; className: string }> = {
  OK: { label: "OK", className: "text-emerald-700" },
  PARTIAL: { label: "Parcial", className: "text-amber-700" },
  FAILED: { label: "Falhou", className: "text-rose-700" },
  RUNNING: { label: "Em andamento", className: "text-sky-700" },
};

export default function SijSettingsCard() {
  const [state, setState] = useState<SijState | null>(null);
  const [rules, setRules] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/painel/integracoes/sij");
    if (!res.ok) return;
    const body = (await res.json()) as SijState;
    setState(body);
    setRules(body.rules);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const clean = Object.fromEntries(
        Object.entries(rules).filter(([, value]) => value),
      );
      const res = await fetch("/api/painel/integracoes/sij", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: clean }),
      });
      const body = await res.json();
      if (!res.ok) {
        setMessage({
          ok: false,
          text: body.error ?? "Não foi possível salvar.",
        });
        return;
      }
      setRules(body.rules);
      setMessage({
        ok: true,
        text: "Regras salvas. Valem para as próximas publicações vinculadas.",
      });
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

      <div>
        <p className="text-sm text-gray-900">
          <strong className="font-semibold">
            Sugestões de etapa no Kanban
          </strong>
        </p>
        <p className="mt-0.5 text-xs text-gray-500">
          Quando uma publicação vinculada for desta categoria, as ações do
          processo recebem uma sugestão para ir à etapa escolhida. A mudança só
          acontece quando alguém confirma. Sem etapa = sem sugestão.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {state.categories.map((category) => (
            <label
              key={category.key}
              className="flex items-center justify-between gap-2 text-xs text-gray-700"
            >
              <span className="min-w-0 truncate">{category.label}</span>
              <select
                value={rules[category.key] ?? ""}
                onChange={(event) =>
                  setRules((current) => ({
                    ...current,
                    [category.key]: event.target.value,
                  }))
                }
                className="w-44 shrink-0 rounded-lg border border-gray-200 px-2 py-1 text-xs"
              >
                <option value="">— sem sugestão —</option>
                {state.stages.map((stage) => (
                  <option key={stage.key} value={stage.key}>
                    {stage.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-sm text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar regras"}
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
                      <td className="py-1 pr-3 whitespace-nowrap">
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
