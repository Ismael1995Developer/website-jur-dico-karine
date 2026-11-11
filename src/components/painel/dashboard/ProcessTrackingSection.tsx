"use client";

/**
 * Dashboard — "Acompanhamento processual" (Fase D). Estoque × atividade e
 * fontes em docs/painel/indicadores.md. Filtro de área próprio (lembrado
 * com Ações/Processos/CRM) e a última sincronização do SIJ.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Gavel,
  Handshake,
  Inbox,
  RefreshCw,
  Scale,
  Timer,
  Workflow,
} from "lucide-react";
import { formatDateTimeBR } from "@/lib/datas";
import type { ProcessTracking } from "@/lib/dashboard/processual-repository";
import {
  readPreferredArea,
  savePreferredArea,
} from "@/lib/acoes/pipeline-preference";
import type { DashboardPeriodValue } from "./DashboardPeriodFilter";

const AREAS: Array<[string, string]> = [
  ["trabalhista", "Trabalhista"],
  ["previdenciario", "Previdenciário"],
  ["familia", "Família"],
  ["civil", "Cível"],
  ["criminal", "Criminal"],
];

const SYNC_STATUS: Record<string, string> = {
  OK: "concluída",
  PARTIAL: "parcial",
  FAILED: "falhou",
  RUNNING: "em andamento",
};

export default function ProcessTrackingSection({
  period,
  periodLabel,
  refreshTick,
}: {
  period: DashboardPeriodValue;
  periodLabel: string;
  /** Muda a cada recarga do Dashboard (foco, Atualizar, outra aba). */
  refreshTick: number;
}) {
  const [area, setArea] = useState<string | null>(null);
  const [data, setData] = useState<ProcessTracking | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const preferred = readPreferredArea() ?? "";
    setArea(AREAS.some(([slug]) => slug === preferred) ? preferred : "");
  }, []);

  useEffect(() => {
    if (area === null) return;
    let cancelled = false;
    const params = new URLSearchParams({
      kind: period.kind,
      year: String(period.year),
    });
    if (period.kind === "month") params.set("month", String(period.month));
    if (period.kind === "quarter")
      params.set("quarter", String(period.quarter));
    if (area) params.set("area", area);
    fetch(`/api/painel/dashboard/processual?${params}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((result: ProcessTracking | null) => {
        if (cancelled) return;
        setError(!result);
        if (result) setData(result);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [area, period, refreshTick]);

  const cards: Array<{
    key: keyof ProcessTracking;
    label: string;
    kind: "estoque" | "atividade";
    title: string;
    href: string;
    icon: typeof Scale;
  }> = [
    {
      key: "processosAtivos",
      label: "Processos ativos",
      kind: "estoque",
      title: "Processos em andamento agora",
      href: "/painel/processos?status=em_andamento",
      icon: Scale,
    },
    {
      key: "novasPublicacoes",
      label: "Novas publicações",
      kind: "atividade",
      title: `Publicações importadas do SIJ em ${periodLabel}`,
      href: "/painel/atualizacoes",
      icon: FileText,
    },
    {
      key: "publicacoesAbertas",
      label: "Publicações a tratar",
      kind: "estoque",
      title:
        "Publicações ainda na caixa (sem processo ou vinculadas, não tratadas)",
      href: "/painel/atualizacoes",
      icon: Inbox,
    },
    {
      key: "sugestoesPendentes",
      label: "Movimentações pendentes",
      kind: "estoque",
      title: "Sugestões de etapa aguardando decisão",
      href: "/painel/atualizacoes",
      icon: Workflow,
    },
    {
      key: "movidasAutomaticamente",
      label: "Movidas automaticamente",
      kind: "atividade",
      title: `Ações movidas por regra automática em ${periodLabel} (não desfeitas)`,
      href: "/painel/atualizacoes",
      icon: Gavel,
    },
    {
      key: "acordosAtivos",
      label: "Acordos em andamento",
      kind: "estoque",
      title: "Acordos com parcela em aberto",
      href: "/painel/acordos",
      icon: Handshake,
    },
    {
      key: "parcelasAVencer",
      label: "Parcelas a vencer (30 dias)",
      kind: "estoque",
      title: "Parcelas de acordo em aberto que vencem nos próximos 30 dias",
      href: "/painel/acordos",
      icon: Timer,
    },
    {
      key: "processosSemAtualizacao",
      label: "Sem atualização (90 dias)",
      kind: "estoque",
      title: "Processos em andamento sem publicação nos últimos 90 dias",
      href: "/painel/processos?status=em_andamento",
      icon: RefreshCw,
    },
  ];

  return (
    <section
      aria-labelledby="processual-title"
      className="rounded-xl border border-gray-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="processual-title"
          className="text-sm font-semibold text-gray-900"
        >
          Acompanhamento processual
        </h2>
        <select
          value={area ?? ""}
          onChange={(event) => {
            setArea(event.target.value);
            if (event.target.value) savePreferredArea(event.target.value);
          }}
          aria-label="Área do acompanhamento processual"
          className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
        >
          <option value="">Todas as áreas</option>
          {AREAS.map(([slug, label]) => (
            <option key={slug} value={slug}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {error && !data ? (
        <p className="text-sm text-rose-700">
          Não foi possível carregar o acompanhamento processual.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {cards.map((card) => (
            <Link
              key={card.key}
              href={card.href}
              title={`${card.title} — ${card.kind === "estoque" ? "situação atual (não depende do período)" : `no período: ${periodLabel}`}`}
              className="rounded-lg p-1 focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <card.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {card.label}
              </span>
              <strong className="block text-2xl text-gray-900">
                {data ? (data[card.key] as number) : "—"}
              </strong>
              <span className="text-[11px] text-gray-400">
                {card.kind === "estoque" ? "agora" : periodLabel}
              </span>
            </Link>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-gray-500">
        Última sincronização SIJ:{" "}
        {data?.lastSync
          ? `${formatDateTimeBR(data.lastSync.startedAt)} · ${SYNC_STATUS[data.lastSync.status] ?? data.lastSync.status}${data.lastSync.errorMessage ? ` — ${data.lastSync.errorMessage}` : ""}`
          : "nenhuma ainda"}
      </p>
    </section>
  );
}
