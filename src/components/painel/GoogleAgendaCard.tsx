"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2 } from "lucide-react";
import { formatDateTimeBR } from "@/lib/datas";

interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  calendarId: string;
  redirectUri: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export default function GoogleAgendaCard() {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [calendarId, setCalendarId] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/integracoes/google")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: GoogleStatus | null) => {
        if (d) {
          setStatus(d);
          setCalendarId((c) => c || d.calendarId);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/google", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, clientSecret, calendarId }),
      });
      if (res.ok) {
        setStatus(await res.json());
        setClientSecret("");
        setMsg("Credenciais salvas.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function sync() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/painel/integracoes/google/sync", {
        method: "POST",
      });
      const d = await res.json();
      setMsg(
        res.ok
          ? `${d.created} evento(s) enviados ao Google Agenda.`
          : (d.error ?? "Falha ao sincronizar."),
      );
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-sky-100 text-sky-700 shrink-0">
          <CalendarClock className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            Google Agenda
            {status?.connected && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> conectado
              </span>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Coloca no Google Agenda os agendamentos confirmados no painel.
            Requer credenciais OAuth de um projeto no Google Cloud.
          </p>
          {status?.connected && (
            <p
              className={`text-xs mt-0.5 ${status.lastSyncError ? "text-red-600" : "text-gray-400"}`}
            >
              {status.lastSyncError
                ? `Falha na última sincronização: ${status.lastSyncError}`
                : status.lastSyncedAt
                  ? `Última sincronização: ${formatDateTimeBR(status.lastSyncedAt)}`
                  : "Ainda não sincronizado."}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <input
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          placeholder={
            status?.configured ? "Client ID (já salvo)" : "Client ID"
          }
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        <input
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          type="password"
          placeholder={
            status?.configured
              ? "Client Secret (deixe em branco p/ manter)"
              : "Client Secret"
          }
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        <input
          value={calendarId}
          onChange={(e) => setCalendarId(e.target.value)}
          placeholder="ID do calendário (ou 'primary')"
          className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
        />
        {status?.redirectUri && (
          <p className="text-xs text-gray-400">
            URI de redirecionamento (registre no Google Cloud):{" "}
            <code className="bg-gray-100 px-1 rounded break-all">
              {status.redirectUri}
            </code>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-dark disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Salvar credenciais"}
          </button>
          <a
            href="/api/painel/integracoes/google/connect"
            className={`px-3 py-1.5 rounded-lg border text-sm font-medium ${
              status?.configured
                ? "border-gray-200 text-gray-700 hover:bg-gray-50"
                : "border-gray-200 text-gray-300 pointer-events-none"
            }`}
          >
            {status?.connected ? "Reconectar" : "Conectar"}
          </a>
          <button
            type="button"
            onClick={sync}
            disabled={syncing || !status?.connected}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            {syncing ? "Sincronizando…" : "Sincronizar agendamentos"}
          </button>
        </div>
        {msg && <p className="text-xs text-gray-500">{msg}</p>}
      </div>
    </div>
  );
}
