"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import RentabilidadeFilterBar, {
  defaultRentabilidadeFilters,
  rentabilidadeFiltersToQuery,
  type RentabilidadeFilterState,
} from "./RentabilidadeFilterBar";
import type { PeriodFilterState } from "@/components/painel/PeriodFilter";
import VisaoGeralTab from "./VisaoGeralTab";
import ClientesTab from "./ClientesTab";
import ProcessosTab from "./ProcessosTab";
import MarketingTab from "./MarketingTab";
import OrigemLeadsTab from "./OrigemLeadsTab";

const TABS = [
  { key: "visao-geral", label: "Visão geral" },
  { key: "clientes", label: "Clientes" },
  { key: "processos", label: "Processos" },
  { key: "marketing", label: "Marketing & Aquisição" },
  { key: "origem", label: "Origem dos leads" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function RentabilidadeHome({
  embedded = false,
  period,
}: {
  /** Renderizado dentro da página Financeiro (Épico 05) — esconde o
   * cabeçalho/link de volta redundantes. Não altera dados nem cálculos. */
  embedded?: boolean;
  /** Período comandado pela página que embute este componente. Quando vem
   * preenchido, o seletor próprio some e a Rentabilidade passa a mostrar
   * exatamente o mesmo mês/intervalo dos indicadores de cima — antes eram
   * dois períodos independentes na mesma tela. */
  period?: PeriodFilterState;
} = {}) {
  const [tab, setTab] = useState<TabKey>("visao-geral");
  const [filters, setFilters] = useState<RentabilidadeFilterState>(
    defaultRentabilidadeFilters,
  );
  // O período de fora vence o local; os demais filtros (responsável, área,
  // canal) continuam sendo desta tela.
  const effectiveFilters: RentabilidadeFilterState = period
    ? { ...filters, ...period }
    : filters;
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">(
    "checking",
  );

  const query = useMemo(
    () => rentabilidadeFiltersToQuery(effectiveFilters).toString(),
    [effectiveFilters],
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/painel/rentabilidade/qualidade-dados`)
      .then((res) => {
        if (cancelled) return;
        setAccess(res.status === 403 ? "denied" : "allowed");
      })
      .catch(() => !cancelled && setAccess("denied"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (access === "checking") {
    return (
      <div className="py-10 text-center text-sm text-gray-400">
        Carregando rentabilidade…
      </div>
    );
  }

  if (access === "denied") {
    return (
      <div
        className={
          embedded
            ? "space-y-3 rounded-xl border border-gray-200 bg-white p-6 text-center"
            : "mx-auto max-w-md space-y-4 py-20 text-center"
        }
      >
        <Lock className="mx-auto h-10 w-10 text-gray-300" />
        <h1 className="text-lg font-semibold text-gray-900">Acesso restrito</h1>
        <p className="text-sm text-gray-500">
          A área de Rentabilidade mostra lucro, margem e investimento em
          marketing — informação sensível, disponível só para administradores.
        </p>
        {!embedded && (
          <Link
            href="/painel/financeiro"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-dark hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar para o Financeiro
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {embedded ? (
        <div>
          <h2 className="text-lg font-bold text-gray-900">Rentabilidade</h2>
          <p className="text-sm text-gray-500">
            Receita real do escritório, aquisição de clientes e retorno sobre
            marketing — separado do valor que apenas transita pelo cliente.
          </p>
        </div>
      ) : (
        <div>
          <Link
            href="/painel/financeiro"
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-4 w-4" /> Financeiro
          </Link>
          <h1 className="mt-2 text-xl font-bold text-gray-900">
            Rentabilidade
          </h1>
          <p className="text-sm text-gray-500">
            Receita real do escritório, aquisição de clientes e retorno sobre
            marketing — separado do valor que apenas transita pelo cliente.
          </p>
        </div>
      )}

      <RentabilidadeFilterBar
        value={effectiveFilters}
        onChange={setFilters}
        hidePeriod={Boolean(period)}
      />

      <div
        className="flex gap-1 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-1"
        role="tablist"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "shrink-0 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === t.key
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "visao-geral" && <VisaoGeralTab query={query} />}
      {tab === "clientes" && <ClientesTab query={query} />}
      {tab === "processos" && <ProcessosTab query={query} />}
      {tab === "marketing" && <MarketingTab query={query} />}
      {tab === "origem" && <OrigemLeadsTab query={query} />}
    </div>
  );
}
