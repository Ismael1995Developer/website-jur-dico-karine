"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FinanceOverview } from "@/lib/financeiro/overview";
import {
  OVERVIEW_MESSAGES,
  loadFinanceOverview,
  overviewRequestUrl,
} from "@/lib/financeiro/overview-client";
import type { OverviewPeriodKind } from "@/lib/financeiro/overview-presentation";
import CashFlowChart from "./CashFlowChart";
import ExpenseCategoryBars from "./ExpenseCategoryBars";
import ForecastVsRealized from "./ForecastVsRealized";
import {
  OverviewCards,
  PortfolioCards,
  ResultComposition,
} from "./OverviewSummary";
import PartnersOverview from "./PartnersOverview";

/** A Visão Geral com os dados prontos da API (F4A) — só apresenta. */
export function FinanceOverviewView({
  overview,
  periodKind,
}: {
  overview: FinanceOverview;
  periodKind: OverviewPeriodKind;
}) {
  return (
    <div className="space-y-4">
      <OverviewCards overview={overview} periodKind={periodKind} />
      <ResultComposition overview={overview} />
      <PortfolioCards overview={overview} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-3">
          <CashFlowChart points={overview.cashFlow} />
        </div>
        <div className="min-w-0 xl:col-span-2">
          <ExpenseCategoryBars categories={overview.expensesByCategory} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-2">
          <ForecastVsRealized overview={overview} />
        </div>
        <div className="min-w-0 xl:col-span-3">
          <PartnersOverview items={overview.partners.items} />
        </div>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  const block = "animate-pulse rounded-xl border border-gray-200 bg-white";
  return (
    <div className="space-y-4" aria-hidden>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${block} h-[116px]`} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={`${block} h-[100px]`} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className={`${block} h-[380px] xl:col-span-3`} />
        <div className={`${block} h-[380px] xl:col-span-2`} />
      </div>
    </div>
  );
}

export type OverviewState =
  | { status: "incomplete" }
  | { status: "loading"; overview: FinanceOverview | null }
  | { status: "ready"; overview: FinanceOverview }
  | { status: "error"; message: string };

/** Cabeçalho + o estado atual (testável sem DOM). Falha aqui fica contida
 * nesta seção: a lista de lançamentos continua utilizável. */
export function FinanceOverviewPanel({
  state,
  periodKind,
  periodLabel,
  onRetry,
}: {
  state: OverviewState;
  periodKind: OverviewPeriodKind;
  periodLabel: string;
  onRetry?: () => void;
}) {
  const busy = state.status === "loading";
  const shown =
    state.status === "ready" || state.status === "loading"
      ? state.overview
      : null;
  return (
    <section
      aria-labelledby="visao-geral-financeira-titulo"
      aria-busy={busy}
      className="space-y-3"
    >
      <div>
        <h2
          id="visao-geral-financeira-titulo"
          className="text-lg font-bold text-gray-900"
        >
          Visão geral financeira
        </h2>
        <p className="text-sm text-gray-500">{periodLabel}</p>
      </div>

      {busy && (
        <p role="status" className="sr-only">
          Carregando visão financeira…
        </p>
      )}

      {state.status === "incomplete" && (
        <p className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-600">
          {OVERVIEW_MESSAGES.incomplete}
        </p>
      )}

      {state.status === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <span>{state.message}</span>
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden /> Tentar novamente
            </Button>
          )}
        </div>
      )}

      {busy && !shown && <OverviewSkeleton />}

      {shown && (
        // Recarga: mantém o desenho anterior esmaecido (sem pular layout).
        <div className={busy ? "opacity-60 transition-opacity" : undefined}>
          <FinanceOverviewView overview={shown} periodKind={periodKind} />
        </div>
      )}
    </section>
  );
}

/**
 * Visão Geral da aba Financeiro. Uma chamada por período (e por mutação na
 * lista — `refreshKey`); cada mudança cancela a anterior.
 */
export default function FinanceOverviewSection({
  from,
  to,
  periodKind,
  periodLabel,
  refreshKey = 0,
}: {
  from: string;
  to: string;
  periodKind: OverviewPeriodKind;
  periodLabel: string;
  /** Incrementado pela lista depois de baixa/exclusão. */
  refreshKey?: number;
}) {
  const url = overviewRequestUrl(from, to);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<OverviewState>(
    url ? { status: "loading", overview: null } : { status: "incomplete" },
  );

  useEffect(() => {
    if (!url) {
      setState({ status: "incomplete" });
      return;
    }
    const controller = new AbortController();
    setState((current) => ({
      status: "loading",
      overview:
        current.status === "ready" || current.status === "loading"
          ? current.overview
          : null,
    }));
    loadFinanceOverview(url, undefined, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setState(
          result.ok
            ? { status: "ready", overview: result.overview }
            : { status: "error", message: result.message },
        );
      })
      .catch(() => {
        // abortada por uma troca de período mais nova — nada a fazer
      });
    return () => controller.abort();
  }, [url, refreshKey, retry]);

  return (
    <FinanceOverviewPanel
      state={state}
      periodKind={periodKind}
      periodLabel={periodLabel}
      onRetry={() => setRetry((value) => value + 1)}
    />
  );
}
