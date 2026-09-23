"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type {
  ProfitabilitySummaryDTO,
  RevenueSeriesPoint,
} from "@/lib/rentabilidade/types";
import type { ClientProfitabilityRow } from "@/lib/rentabilidade/types";
import type { ProcessProfitabilityRow } from "@/lib/rentabilidade/types";
import { formatBRL } from "@/lib/financeiro/labels";
import { formatCnj } from "@/lib/processos/cnj";
import {
  formatBRLOrNA,
  formatMultiplierOrNA,
  formatPercentOrNA,
} from "./format";
import { KpiCard } from "./KpiCard";
import RevenueSeriesChart from "./RevenueSeriesChart";
import { PrevistoRecebidoBar } from "./PrevistoRecebidoBar";

export default function VisaoGeralTab({ query }: { query: string }) {
  const [summary, setSummary] = useState<ProfitabilitySummaryDTO | null>(null);
  const [series, setSeries] = useState<RevenueSeriesPoint[]>([]);
  const [topClients, setTopClients] = useState<ClientProfitabilityRow[]>([]);
  const [topProcesses, setTopProcesses] = useState<ProcessProfitabilityRow[]>(
    [],
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/painel/rentabilidade/resumo?${query}`).then((r) =>
        r.ok ? r.json() : null,
      ),
      fetch(`/api/painel/rentabilidade/clientes?${query}`).then((r) =>
        r.ok ? r.json() : null,
      ),
      fetch(`/api/painel/rentabilidade/processos?${query}`).then((r) =>
        r.ok ? r.json() : null,
      ),
    ]).then(([resumoData, clientesData, processosData]) => {
      if (cancelled) return;
      setSummary(resumoData?.summary ?? null);
      setSeries(resumoData?.series ?? []);
      setTopClients((clientesData?.clients ?? []).slice(0, 5));
      setTopProcesses((processosData?.processes ?? []).slice(0, 5));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (loading || !summary) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando indicadores…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          label="Receita do escritório"
          value={formatBRL(summary.receita)}
          current={summary.receita}
          previous={summary.receitaAnterior}
          tone="emerald"
        />
        {summary.participacaoParceiros > 0 && (
          <>
            <KpiCard
              label="Receita bruta"
              value={formatBRL(summary.receitaBruta)}
            />
            <KpiCard
              label="Participação parceiros"
              value={formatBRL(summary.participacaoParceiros)}
              tone="danger"
            />
          </>
        )}
        <KpiCard
          label="Resultado"
          value={formatBRL(summary.resultado)}
          tone={summary.resultado >= 0 ? "default" : "danger"}
        />
        <KpiCard label="Margem" value={formatPercentOrNA(summary.margem)} />
        <KpiCard
          label="Honorários recebidos"
          value={formatBRL(summary.honorariosRecebidos)}
        />
        <KpiCard
          label="Sucumbência recebida"
          value={formatBRL(summary.sucumbenciaRecebida)}
        />
        <KpiCard label="Despesas" value={formatBRL(summary.despesas)} />
        <KpiCard
          label="Ticket médio (contrato)"
          value={formatBRLOrNA(summary.ticketMedioContrato)}
        />
        <KpiCard
          label="LTV médio da carteira"
          value={formatBRLOrNA(summary.ltvMedio)}
        />
        <KpiCard
          label="Novos clientes"
          value={String(summary.novosClientes)}
          current={summary.novosClientes}
          previous={summary.novosClientesAnterior}
        />
        <KpiCard
          label="Contratos fechados"
          value={String(summary.contratosFechados)}
          current={summary.contratosFechados}
          previous={summary.contratosFechadosAnterior}
        />
        <KpiCard label="CAC" value={formatBRLOrNA(summary.cac)} lowerIsBetter />
        <KpiCard
          label="Investimento em marketing"
          value={formatBRL(summary.investimentoMarketing)}
        />
        <KpiCard label="ROAS" value={formatMultiplierOrNA(summary.roas)} />
      </div>

      <RevenueSeriesChart data={series} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PrevistoRecebidoBar
          label="Honorários — previsto x recebido"
          previsto={summary.honorarios.previsto}
          recebido={summary.honorarios.recebido}
          percentual={summary.honorarios.percentual}
          colorClass="bg-blue-600"
        />
        <PrevistoRecebidoBar
          label="Sucumbência — previsto x recebido"
          previsto={summary.sucumbencia.previsto}
          recebido={summary.sucumbencia.recebido}
          percentual={summary.sucumbencia.percentual}
          colorClass="bg-violet-600"
        />
        {summary.parceiros.previsto > 0 && (
          <PrevistoRecebidoBar
            label="Parceiros — previsto x repassado"
            previsto={summary.parceiros.previsto}
            recebido={summary.parceiros.recebido}
            percentual={summary.parceiros.percentual}
            colorClass="bg-amber-600"
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">
            Top clientes por receita
          </h3>
          {topClients.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              Sem receita neste período.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {topClients.map((c) => (
                <li
                  key={c.clientId}
                  className="flex items-center justify-between py-2"
                >
                  <Link
                    href={`/painel/clientes/${c.clientId}`}
                    className="truncate text-sm text-gray-700 hover:text-primary hover:underline"
                  >
                    {c.clientName}
                  </Link>
                  <span className="shrink-0 text-sm font-semibold text-emerald-700">
                    {formatBRL(c.receita)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">
            Top processos por resultado
          </h3>
          {topProcesses.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              Sem resultado neste período.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {topProcesses.map((p) => (
                <li
                  key={p.processId}
                  className="flex items-center justify-between py-2"
                >
                  <Link
                    href={`/painel/processos/${p.processId}`}
                    className="truncate text-sm text-gray-700 hover:text-primary hover:underline"
                  >
                    {p.processNumber
                      ? formatCnj(p.processNumber)
                      : "Aguardando protocolo"}
                    <span className="ml-1 text-xs text-gray-400">
                      {p.clientName}
                    </span>
                  </Link>
                  <span
                    className={`shrink-0 text-sm font-semibold ${p.resultado >= 0 ? "text-emerald-700" : "text-danger"}`}
                  >
                    {formatBRL(p.resultado)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
