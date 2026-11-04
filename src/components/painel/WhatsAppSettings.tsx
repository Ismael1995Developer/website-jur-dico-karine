"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, LogOut, RefreshCw, Smartphone } from "lucide-react";
import type { WhatsAppStatus } from "@/lib/whatsapp/types";

export default function WhatsAppSettings() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel/whatsapp/status")
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | (WhatsAppStatus & { error?: string })
          | null;
        if (!response.ok || !body?.status) {
          setError(
            typeof body?.error === "string"
              ? body.error
              : "Não foi possível ler o WhatsApp.",
          );
          return;
        }
        setStatus(body);
        setError(null);
      })
      .catch(() => setError("Não foi possível ler o WhatsApp."));
  }, []);

  useEffect(() => {
    load();
    const waiting =
      status?.status === "connecting" ||
      status?.status === "qr_ready" ||
      status?.status === "resetting";
    const timer = window.setInterval(load, waiting ? 2000 : 8000);
    return () => window.clearInterval(timer);
  }, [load, status?.status]);

  async function run(path: string, label: string) {
    setBusy(label);
    setError(null);
    try {
      const response = await fetch(path, { method: "POST" });
      const body = (await response.json()) as WhatsAppStatus & {
        error?: string;
      };
      if (!response.ok) {
        setError(
          typeof body.error === "string"
            ? body.error
            : "Não foi possível atualizar a conexão.",
        );
        return;
      }
      if (body.status) setStatus(body);
      else load();
    } catch {
      setError("Não foi possível atualizar a conexão.");
    } finally {
      setBusy(null);
    }
  }

  const connected = status?.status === "connected";
  const detail =
    status?.error?.message ??
    (connected && status?.phone
      ? `Conectado no número ${status.phone}.`
      : "Escaneie o QR com o WhatsApp do escritório: Aparelhos conectados.");

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="shrink-0 rounded-lg bg-emerald-50 p-2 text-emerald-700">
          <Smartphone className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900">WhatsApp</p>
          <p className="mt-0.5 text-xs text-gray-500">{detail}</p>
        </div>
      </div>

      {status?.qrDataUrl ? (
        <img
          src={status.qrDataUrl}
          alt="QR Code para conectar o WhatsApp"
          className="mx-auto mt-4 h-56 w-56 rounded-lg border border-gray-200"
        />
      ) : null}

      {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {!connected ? (
          <button
            type="button"
            onClick={() => run("/api/painel/whatsapp/start", "conectar")}
            disabled={busy != null}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy === "conectar" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
            {status?.status === "qr_ready" ? "Gerar de novo" : "Conectar"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => run("/api/painel/whatsapp/reset", "reset")}
          disabled={busy != null}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${busy === "reset" ? "animate-spin" : ""}`}
          />
          Resetar sessão
        </button>
        {connected ? (
          <button
            type="button"
            onClick={() => run("/api/painel/whatsapp/logout", "sair")}
            disabled={busy != null}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            Desconectar
          </button>
        ) : null}
      </div>
    </section>
  );
}
