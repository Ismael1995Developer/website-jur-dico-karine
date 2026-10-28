/**
 * Peças visuais da Visão Geral do Financeiro (F4B) — mesmos tokens dos cards
 * atuais do Financeiro/Rentabilidade (cartão branco `rounded-xl`, rótulo em
 * caixa-alta cinza, valor em negrito). Nada de segunda linguagem visual.
 */

import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";

/** Cores das séries — paleta já validada do sistema (dashboard/RevenueChart,
 * skill dataviz: `validate_palette.js` passa em todos os checks). */
export const SERIES_COLORS = {
  revenue: "#059669", // emerald-600
  expenses: "#dc2626", // red-600
  result: "#2563eb", // blue-600
  /** Previsto × Realizado: par validado, sem cor de status nem de
   * receita/despesa (o eixo é a identidade, não o tipo). */
  forecast: "#0891b2", // cyan-600
  realized: "#7c3aed", // violet-600
} as const;

export function SectionCard({
  titleId,
  title,
  subtitle,
  children,
  className = "",
}: {
  titleId: string;
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className={`min-w-0 rounded-xl border border-gray-200 bg-white p-4 ${className}`}
    >
      <h3 id={titleId} className="text-sm font-semibold text-gray-900">
        {title}
      </h3>
      {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
      {children}
    </p>
  );
}

/** Quadradinho de cor ao lado do TEXTO (a identidade nunca é só a cor). */
export function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
      style={{ backgroundColor: color }}
    />
  );
}

export function MetricCard({
  label,
  value,
  valueClassName = "text-gray-900",
  icon: Icon,
  action,
  children,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  /** Ícone do indicador (decorativo — o rótulo é o texto). */
  icon?: LucideIcon;
  /** Acesso ao detalhamento: os registros que compõem o número. */
  action?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-gray-200 bg-white p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-600">
        {Icon && (
          <Icon className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        )}
        {label}
      </p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${valueClassName}`}>
        {value}
      </p>
      {children && <div className="mt-1 space-y-1 text-xs">{children}</div>}
      {action && (
        <Link
          href={action.href}
          className="mt-auto inline-flex items-center gap-0.5 self-start rounded pt-2 text-xs font-medium text-brand-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {action.label}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}
