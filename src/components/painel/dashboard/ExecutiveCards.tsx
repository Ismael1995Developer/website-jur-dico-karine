import {
  ArrowDownCircle,
  ArrowUpCircle,
  Briefcase,
  CalendarClock,
  Handshake,
  Landmark,
  Scale,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { formatBRL } from "@/lib/financeiro/labels";
import { cn } from "@/lib/utils";
import type {
  ExecutiveCommercial,
  ExecutiveFinance,
} from "@/lib/dashboard/executive-repository";

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? null : null;
  return ((current - previous) / previous) * 100;
}

function ChangeBadge({
  current,
  previous,
}: {
  current: number;
  previous: number;
}) {
  const change = percentChange(current, previous);
  if (change === null) return null;
  const positive = change >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium",
        positive ? "text-emerald-700" : "text-red-700",
      )}
      title="Comparado ao período anterior equivalente"
    >
      {positive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {positive ? "+" : ""}
      {change.toFixed(1)}%
    </span>
  );
}

function Card({
  icon: Icon,
  tone,
  label,
  value,
  sub,
  href,
}: {
  icon: typeof Wallet;
  tone: string;
  label: string;
  value: string;
  sub?: React.ReactNode;
  href?: string;
}) {
  const content = (
    <>
      <div className={cn("mb-2 inline-flex rounded-lg p-2", tone)}>
        <Icon className="h-4 w-4 text-white" />
      </div>
      <p className="text-lg font-bold text-gray-900">{value}</p>
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <span>{label}</span>
        {sub}
      </div>
    </>
  );
  const className =
    "rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary";
  if (href) {
    return (
      <a href={href} className={className}>
        {content}
      </a>
    );
  }
  return <div className={className}>{content}</div>;
}

/** Camada de cards executivos (Épico 03) — financeiro + comercial do período
 * selecionado no filtro global. Snapshots (carteira aberta, clientes
 * ativos/em negociação, processos ativos, acordos ativos) não têm
 * comparativo — não recortam pelo período, são "agora". */
export default function ExecutiveCards({
  finance,
  commercial,
}: {
  finance: ExecutiveFinance;
  commercial: ExecutiveCommercial;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      <Card
        icon={TrendingUp}
        tone="bg-emerald-600"
        label="Receita do período"
        value={formatBRL(finance.receita)}
        sub={
          <ChangeBadge
            current={finance.receita}
            previous={finance.receitaAnterior}
          />
        }
        href="/painel/financeiro?type=receita&status=pago"
      />
      <Card
        icon={CalendarClock}
        tone="bg-blue-600"
        label="Previsto no período"
        value={formatBRL(finance.previsto)}
        sub={
          <span className="text-xs text-gray-500">
            {formatBRL(finance.previstoAReceber)} ainda a receber
            {finance.participacaoParceiros > 0
              ? ` · ${formatBRL(finance.participacaoParceiros)} de parceiros`
              : ""}
          </span>
        }
      />
      <Card
        icon={Landmark}
        tone={finance.lucro >= 0 ? "bg-sky-600" : "bg-red-600"}
        label="Lucro do período"
        value={formatBRL(finance.lucro)}
      />
      <Card
        icon={ArrowUpCircle}
        tone="bg-teal-600"
        label="Fluxo de caixa (entradas / saídas)"
        value={`${formatBRL(finance.fluxoCaixa.entradas)} / ${formatBRL(finance.fluxoCaixa.saidas)}`}
      />
      <Card
        icon={Wallet}
        tone="bg-amber-600"
        label="Valores a receber"
        value={formatBRL(finance.aReceber)}
        sub={
          finance.vencido > 0 ? (
            <span className="text-xs text-red-600">
              {formatBRL(finance.vencido)} vencidos
            </span>
          ) : undefined
        }
        href="/painel/financeiro?type=receita&status=aberto"
      />
      <Card
        icon={ArrowDownCircle}
        tone="bg-rose-600"
        label="Valores a pagar"
        value={formatBRL(finance.aPagar)}
        href="/painel/financeiro?type=despesa&status=aberto"
      />
      <Card
        icon={Scale}
        tone={finance.saldo >= 0 ? "bg-indigo-600" : "bg-red-600"}
        label="Saldo do período"
        value={formatBRL(finance.saldo)}
      />
      <Card
        icon={Handshake}
        tone="bg-purple-600"
        label="Contratos fechados"
        value={String(commercial.contratosFechados)}
        sub={
          <ChangeBadge
            current={commercial.contratosFechados}
            previous={commercial.contratosFechadosAnterior}
          />
        }
        href="/painel/clientes"
      />
      <Card
        icon={UserPlus}
        tone="bg-sky-600"
        label="Novos clientes"
        value={String(commercial.novosClientes)}
        sub={
          <ChangeBadge
            current={commercial.novosClientes}
            previous={commercial.novosClientesAnterior}
          />
        }
        href="/painel/clientes"
      />
      <Card
        icon={Users}
        tone="bg-cyan-600"
        label="Clientes ativos"
        value={String(commercial.clientesAtivos)}
        href="/painel/clientes?status=active"
      />
      <Card
        icon={UserCheck}
        tone="bg-orange-600"
        label="Clientes em negociação"
        value={String(commercial.clientesEmNegociacao)}
        href="/painel/crm"
      />
      <Card
        icon={Briefcase}
        tone="bg-slate-600"
        label="Processos ativos"
        value={String(commercial.processosAtivos)}
        href="/painel/processos?status=em_andamento"
      />
      <Card
        icon={Handshake}
        tone="bg-emerald-700"
        label="Acordos fechados no período"
        value={String(commercial.acordosFechados)}
        sub={
          <span className="text-xs text-gray-400">
            {commercial.acordosAtivos} ativos agora
          </span>
        }
        href="/painel/acordos"
      />
    </div>
  );
}
