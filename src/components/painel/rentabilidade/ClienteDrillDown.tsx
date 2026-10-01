"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, X } from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatCnj } from "@/lib/processos/cnj";
import { marketingChannelLabel } from "@/lib/marketing/channels";
import type { ClientProfitabilityDetail } from "@/lib/rentabilidade/types";
import { SEM_DADOS, formatBRLOrNA } from "./format";
import { formatDateBR, formatInstantDateBR } from "@/lib/datas";

export default function ClienteDrillDown({
  clientId,
  query,
  onClose,
}: {
  clientId: number;
  query: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ClientProfitabilityDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/painel/rentabilidade/clientes/${clientId}?${query}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setDetail(data?.client ?? null);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [clientId, query]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10">
      <div className="w-full max-w-3xl rounded-xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {detail?.clientName ?? "Carregando…"}
            </h2>
            {detail && (
              <Link
                href={`/painel/clientes/${detail.clientId}`}
                className="inline-flex items-center gap-1 text-xs text-primary-dark hover:underline"
              >
                Ver ficha do cliente <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading || !detail ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin" /> Carregando…
          </div>
        ) : (
          <div className="max-h-[75vh] space-y-5 overflow-y-auto px-5 py-4">
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Resumo
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat
                  label="Receita total"
                  value={formatBRL(detail.resumo.receitaTotal)}
                />
                <Stat
                  label="Resultado"
                  value={formatBRL(detail.resumo.resultado)}
                  tone={detail.resumo.resultado >= 0 ? "emerald" : "danger"}
                />
                <Stat
                  label="LTVA"
                  value={formatBRL(detail.resumo.ltva)}
                  tone="emerald"
                />
                <Stat
                  label="Ticket médio"
                  value={formatBRLOrNA(detail.resumo.ticketMedio)}
                />
                <Stat
                  label="Contratos"
                  value={String(detail.resumo.contratos)}
                />
                <Stat
                  label="Processos"
                  value={String(detail.resumo.processos)}
                />
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Origem
              </h3>
              <div className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                <p>
                  <span className="text-gray-400">Canal:</span>{" "}
                  {detail.origem.channel
                    ? marketingChannelLabel(detail.origem.channel)
                    : "—"}
                </p>
                {detail.origem.campaign && (
                  <p>
                    <span className="text-gray-400">Campanha:</span>{" "}
                    {detail.origem.campaign}
                  </p>
                )}
                <p>
                  <span className="text-gray-400">Adquirido em:</span>{" "}
                  {formatInstantDateBR(detail.origem.acquiredAt)}
                </p>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Receitas
              </h3>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <Stat
                  label="Honorários"
                  value={formatBRL(detail.receitas.honorarios)}
                />
                <Stat
                  label="Sucumbência"
                  value={formatBRL(detail.receitas.sucumbencia)}
                />
                <Stat
                  label="Outras"
                  value={formatBRL(detail.receitas.outras)}
                />
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Despesas
              </h3>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <Stat
                  label="Custas"
                  value={formatBRL(detail.despesas.custas)}
                />
                <Stat
                  label="Administrativas"
                  value={formatBRL(detail.despesas.administrativas)}
                />
                <Stat
                  label="Outras"
                  value={formatBRL(detail.despesas.outras)}
                />
              </div>
            </section>

            {detail.processos.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Processos
                </h3>
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {detail.processos.map((p) => (
                    <li
                      key={p.processId}
                      className="flex items-center justify-between px-3 py-2 text-sm"
                    >
                      <Link
                        href={`/painel/processos/${p.processId}`}
                        className="text-primary-dark hover:underline"
                      >
                        {p.processNumber
                          ? formatCnj(p.processNumber)
                          : "Aguardando protocolo"}
                      </Link>
                      <span
                        className={
                          p.resultado >= 0 ? "text-emerald-700" : "text-danger"
                        }
                      >
                        {formatBRL(p.resultado)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {detail.acordos.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Acordos
                </h3>
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {detail.acordos.map((a) => (
                    <li key={a.agreementId} className="px-3 py-2 text-sm">
                      <p className="font-medium text-gray-800">
                        {a.agreementNumber}
                      </p>
                      <p className="text-xs text-gray-500">
                        Honorários {formatBRL(a.honorarios)} · Sucumbência{" "}
                        {formatBRL(a.sucumbencia)} · Cliente{" "}
                        {formatBRL(a.valorCliente)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                Histórico
              </h3>
              {detail.historico.length === 0 ? (
                <p className="text-sm text-gray-400">{SEM_DADOS}</p>
              ) : (
                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                  {detail.historico.slice(0, 20).map((h, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between px-3 py-2 text-sm"
                    >
                      <span className="text-gray-600">
                        {formatDateBR(h.date)} · {h.description}
                      </span>
                      <span
                        className={
                          h.type === "receita"
                            ? "text-emerald-700"
                            : "text-danger"
                        }
                      >
                        {h.type === "receita" ? "+" : "−"}
                        {formatBRL(h.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "emerald" | "danger";
}) {
  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <p className="text-xs text-gray-400">{label}</p>
      <p
        className={`mt-0.5 text-sm font-semibold ${
          tone === "emerald"
            ? "text-emerald-700"
            : tone === "danger"
              ? "text-danger"
              : "text-gray-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
