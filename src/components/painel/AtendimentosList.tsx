"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, ClipboardList } from "lucide-react";
import { AREA_LABELS } from "@/lib/processos/labels";
import { formatBRL } from "@/lib/financeiro/labels";
import type { AttendanceListResult } from "@/lib/atendimentos/types";
import { Button } from "@/components/ui/button";
import { BrDateInput } from "@/components/ui/BrDateInput";
import { formatInstantDateBR } from "@/lib/datas";

export default function AtendimentosList() {
  const [data, setData] = useState<AttendanceListResult | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFrom(params.get("from") ?? "");
    setTo(params.get("to") ?? "");
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!initialized) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setLoading(true);
    setError("");
    fetch(`/api/painel/atendimentos?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Não foi possível carregar.");
        setData(await response.json());
      })
      .catch((cause) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setError("Não foi possível carregar os atendimentos.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [from, initialized, to]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button asChild>
          <Link href="/painel/atendimentos/novo">
            <Plus className="w-4 h-4" /> Novo atendimento
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <BrDateInput
          aria-label="Atendimentos a partir de"
          value={from}
          onChange={(value) => setFrom(value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <BrDateInput
          aria-label="Atendimentos até"
          value={to}
          onChange={(value) => setTo(value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      ) : loading || data === null ? (
        <div className="flex items-center gap-2 text-gray-400 py-16 justify-center">
          <Loader2 className="w-5 h-5 animate-spin" /> Carregando…
        </div>
      ) : data.attendances.length === 0 ? (
        <div className="border border-dashed border-gray-200 rounded-xl p-10 text-center text-sm text-gray-400 flex flex-col items-center gap-2">
          <ClipboardList className="w-6 h-6" />
          Nenhum atendimento registrado ainda.
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
          {data.attendances.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
            >
              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-primary/10 text-primary-dark">
                {AREA_LABELS[a.area] ?? a.area}
              </span>
              <div className="flex-1 min-w-0">
                <Link
                  href={`/painel/clientes/${a.clientId}`}
                  className="text-sm font-medium text-gray-800 hover:underline truncate block"
                >
                  {a.clientName ?? "Cliente"}
                </Link>
                <p className="text-xs text-gray-400 truncate">
                  {a.summary ?? "Sem resumo"}
                  {a.processNumber ? ` · ${a.processNumber}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-gray-600">
                  {formatInstantDateBR(a.createdAt)}
                </p>
                {a.estimatedValue != null && (
                  <p className="text-xs font-medium text-emerald-700">
                    {formatBRL(a.estimatedValue)}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
