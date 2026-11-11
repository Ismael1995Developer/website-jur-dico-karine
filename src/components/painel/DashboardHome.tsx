"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileSignature,
  FileText,
  Flame,
  Gavel,
  Handshake,
  KanbanSquare,
  RefreshCw,
  Scale,
  ShieldAlert,
  UserSquare2,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DeadlineStatus } from "@/lib/processos/deadline-status";
import type { DashboardData } from "@/lib/dashboard/types";
import type { ExecutiveDashboardData } from "@/lib/dashboard/executive-repository";
import DashboardPeriodFilter, {
  periodLabel,
  type DashboardPeriodValue,
} from "./dashboard/DashboardPeriodFilter";
import ExecutiveCards from "./dashboard/ExecutiveCards";
import RevenueChart from "./dashboard/RevenueChart";
import CommercialChart from "./dashboard/CommercialChart";
import QuarterlyEstimateCard from "./dashboard/QuarterlyEstimateCard";
import PublicacoesAccordion from "./dashboard/PublicacoesAccordion";
import ProcessTrackingSection from "./dashboard/ProcessTrackingSection";
import { onDataChanged } from "@/lib/painel-events";
import {
  formatDateBR,
  formatDateTimeBR,
  formatInstantDateBR,
  saoPauloDateKey,
} from "@/lib/datas";

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

const DEADLINE_META: Record<DeadlineStatus, { label: string; badge: string }> =
  {
    vencido: { label: "Vencido", badge: "bg-red-100 text-red-700" },
    urgente: { label: "Urgente", badge: "bg-orange-100 text-orange-700" },
    proximo: { label: "Próximo", badge: "bg-amber-100 text-amber-700" },
    no_prazo: { label: "No prazo", badge: "bg-gray-100 text-gray-600" },
    concluido: {
      label: "Concluído",
      badge: "bg-emerald-100 text-emerald-700",
    },
  };

function initialPeriod(): DashboardPeriodValue {
  const [year, month] = saoPauloDateKey().split("-").map(Number);
  return {
    kind: "month",
    year,
    month,
    quarter: Math.floor((month - 1) / 3) + 1,
  };
}

export default function DashboardHome() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [state, setState] = useState<
    "loading" | "ready" | "error" | "forbidden"
  >("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState(false);
  const dataRef = useRef<DashboardData | null>(null);
  const requestRef = useRef<Promise<void> | null>(null);
  const confirmationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [period, setPeriod] = useState<DashboardPeriodValue>(initialPeriod);
  const [execData, setExecData] = useState<ExecutiveDashboardData | null>(null);
  const [execLoading, setExecLoading] = useState(true);
  // Incrementa a cada recarga do bloco principal (foco, "Atualizar"): o bloco
  // executivo recarrega junto — antes só mudava ao trocar o período.
  const [execTick, setExecTick] = useState(0);

  const load = useCallback((showConfirmation = false) => {
    if (requestRef.current) return requestRef.current;
    // Primeira carga: o efeito do período já busca o bloco executivo.
    if (dataRef.current) setExecTick((tick) => tick + 1);
    if (dataRef.current) setRefreshing(true);
    else setState("loading");
    setErrorMessage(null);

    const request = (async () => {
      try {
        const response = await fetch("/api/painel/dashboard", {
          cache: "no-store",
        });
        if (response.status === 403) {
          setState("forbidden");
          return;
        }
        if (!response.ok)
          throw new Error("Não foi possível consultar os dados.");
        const nextData = (await response.json()) as DashboardData;
        dataRef.current = nextData;
        setData(nextData);
        setState("ready");
        if (showConfirmation) {
          setUpdated(true);
          if (confirmationTimerRef.current)
            clearTimeout(confirmationTimerRef.current);
          confirmationTimerRef.current = setTimeout(
            () => setUpdated(false),
            3000,
          );
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar o Dashboard.",
        );
        if (!dataRef.current) setState("error");
      } finally {
        setRefreshing(false);
        requestRef.current = null;
      }
    })();
    requestRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    // Outra aba mudou ações/publicações: recarrega sem polling.
    const stopListening = onDataChanged(refresh);
    return () => {
      stopListening();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      if (confirmationTimerRef.current)
        clearTimeout(confirmationTimerRef.current);
    };
  }, [load]);

  // Camada executiva: recarrega só este bloco quando o período muda — nunca
  // a página inteira (Épico 02.2) — e junto com cada recarga do principal.
  useEffect(() => {
    let cancelled = false;
    setExecLoading(true);
    const params = new URLSearchParams({
      kind: period.kind,
      year: String(period.year),
    });
    if (period.kind === "month") params.set("month", String(period.month));
    if (period.kind === "quarter")
      params.set("quarter", String(period.quarter));
    fetch(`/api/painel/dashboard/executivo?${params}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((result: ExecutiveDashboardData | null) => {
        if (!cancelled && result) setExecData(result);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setExecLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, execTick]);

  if (state === "forbidden") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
        <ShieldAlert className="mb-2 h-6 w-6" />
        <h1 className="text-lg font-semibold">Acesso não permitido</h1>
        <p className="mb-0 text-sm">
          Seu perfil não possui permissão para consultar os indicadores do
          escritório.
        </p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        <p className="text-sm font-medium">
          {errorMessage ?? "Não foi possível carregar o Dashboard."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          className="mt-3"
        >
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (state === "loading" || !data) return <DashboardSkeleton />;

  const kpis = data.kpis;
  const periods = data.meta.periods;
  const todayAgenda = `view=lista&from=${periods.today}&to=${periods.today}`;
  const commercial = execData?.commercial;
  const selectedPeriodLabel = periodLabel(period);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load(true)}
          loading={refreshing}
          leftIcon={!refreshing ? <RefreshCw className="h-4 w-4" /> : undefined}
          aria-label="Atualizar todos os indicadores do Dashboard"
        >
          Atualizar
        </Button>
      </div>

      {updated && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4" /> Indicadores atualizados.
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <span>{errorMessage} Os últimos dados válidos foram mantidos.</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2" aria-label="Ações rápidas">
        <QuickAction
          href="/painel/atendimentos/novo"
          icon={ClipboardList}
          label="Atendimento"
        />
        <QuickAction
          href="/painel/clientes/novo"
          icon={UserSquare2}
          label="Novo cliente"
        />
        <QuickAction
          href="/painel/contratos/novo"
          icon={FileCheck2}
          label="Contrato assinado"
        />
        <QuickAction
          href="/painel/processos/novo"
          icon={Scale}
          label="Novo processo"
        />
        <QuickAction
          href="/painel/financeiro/novo"
          icon={Wallet}
          label="Novo lançamento"
        />
        <QuickAction
          href="/painel/acoes/novo"
          icon={KanbanSquare}
          label="Nova ação"
        />
        <QuickAction
          href="/painel/acordos/novo"
          icon={Handshake}
          label="Novo acordo"
        />
        <QuickAction
          href="/painel/documentos/gerar"
          icon={FileSignature}
          label="Gerar documento"
        />
        <QuickAction
          href="/painel/posts/novo"
          icon={FileText}
          label="Novo artigo"
        />
      </div>

      {/* 1. Filtro global de período */}
      <DashboardPeriodFilter
        value={period}
        onChange={setPeriod}
        loading={execLoading}
      />

      {/* 2. Cards operacionais e agenda */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <SectionCard title="Hoje">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=PRAZO`}
              icon={CalendarClock}
              label="Prazos hoje"
              value={data.foco.prazos}
              title="Prazos não concluídos com vencimento hoje (processos e Agenda, inclusive Google)"
            />
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=AUDIENCIA`}
              icon={Gavel}
              label="Audiências hoje"
              value={data.foco.audiencias}
              title="Audiências agendadas para hoje (processos e Agenda, inclusive Google)"
            />
            <Stat
              href={`/painel/atendimentos?from=${periods.today}&to=${periods.today}`}
              icon={ClipboardList}
              label="Atendimentos hoje"
              value={data.foco.atendimentos}
              title="Atendimentos criados hoje"
            />
            <Stat
              href={`/painel/agenda?${todayAgenda}&category=AGENDAMENTO`}
              icon={CalendarDays}
              label="Agendamentos hoje"
              value={data.foco.agendamentos}
              title="Agendamentos novos ou confirmados para hoje (inclusive Google)"
            />
            <Stat
              href={`/painel/agenda?${todayAgenda}`}
              icon={Users}
              label="Compromissos hoje"
              value={data.foco.compromissos}
              title="Reuniões, perícias e outros compromissos de hoje (inclusive Google)"
            />
            <Stat
              href={`/painel/acoes?dueFrom=${periods.today}&dueTo=${periods.today}`}
              icon={KanbanSquare}
              label="Ações hoje"
              value={data.foco.acoes}
              title="Ações não concluídas com prazo hoje"
            />
            <Stat
              href="/painel/processos?status=pre_protocolo"
              icon={FileSignature}
              label="Protocolos pendentes"
              value={data.foco.protocolosPendentes}
              title="Pré-processos aguardando número CNJ"
            />
            <Stat
              href="/painel/lembretes"
              icon={Bell}
              label="Lembretes vencidos"
              value={data.foco.lembretesVencidos}
              title="Lembretes vencidos e não resolvidos de todo o escritório"
            />
          </div>
        </SectionCard>
        <SectionCard title="Próximos dias">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat
              href={`/painel/agenda?view=lista&category=PRAZO&from=${periods.today}&to=${periods.next7End}`}
              icon={CalendarClock}
              label="Prazos (7 dias)"
              value={kpis.prazos7dias}
              title="Prazos não concluídos de hoje até os próximos sete dias (inclusive Agenda/Google)"
            />
            <Stat
              href="/painel/agenda?view=lista&category=PRAZO&late=true"
              icon={AlertTriangle}
              label="Prazos vencidos"
              value={kpis.prazosVencidos}
              title="Prazos não concluídos anteriores a hoje"
            />
            <Stat
              href={`/painel/agenda?view=lista&category=AUDIENCIA&from=${periods.today}&to=${periods.next30End}`}
              icon={Gavel}
              label="Audiências (30 dias)"
              value={kpis.audienciasProximas}
              title="Audiências agendadas nos próximos 30 dias (inclusive Agenda/Google)"
            />
            <Stat
              href="/painel/crm?temperature=hot"
              icon={Flame}
              label="Leads quentes"
              value={kpis.leadsQuentes}
              title="Leads quentes que não são bots"
            />
            <Stat
              href="/painel/agendamentos?status=NOVO"
              icon={CalendarDays}
              label="Agendamentos novos"
              value={kpis.agendamentosNovos}
              title="Agendamentos com status Novo"
            />
          </div>
        </SectionCard>
      </div>

      {commercial && (
        <SectionCard title={`Atividade em ${selectedPeriodLabel}`}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Stat
              href="/painel/atendimentos"
              icon={ClipboardList}
              label="Atendimentos"
              value={commercial.atendimentos}
              title="Atendimentos criados no período selecionado"
            />
            <Stat
              href="/painel/processos"
              icon={Scale}
              label="Processos cadastrados"
              value={commercial.processosCriados}
              title="Processos cadastrados no período selecionado"
            />
            <Stat
              href="/painel/acoes"
              icon={ClipboardCheck}
              label="Ações cadastradas"
              value={commercial.acoesCriadas}
              title="Ações cadastradas no período selecionado"
            />
          </div>
        </SectionCard>
      )}

      <ProcessTrackingSection
        period={period}
        periodLabel={selectedPeriodLabel}
        refreshTick={execTick}
      />

      {/* 3. Cards executivos principais */}
      <section
        aria-labelledby="executive-title"
        className={
          execLoading && execData ? "opacity-60 transition-opacity" : ""
        }
      >
        <h2
          id="executive-title"
          className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500"
        >
          Visão executiva — {selectedPeriodLabel}
        </h2>
        {execData ? (
          <ExecutiveCards
            finance={execData.finance}
            commercial={execData.commercial}
          />
        ) : (
          <ExecutiveCardsSkeleton />
        )}
      </section>

      {/* 4. Gráficos financeiros/comerciais */}
      {execData && (
        <div
          className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${execLoading ? "opacity-60 transition-opacity" : ""}`}
        >
          <RevenueChart data={execData.revenueSeries} />
          <CommercialChart data={execData.commercialSeries} />
        </div>
      )}
      {execData && <QuarterlyEstimateCard estimate={execData.estimate} />}

      {/* 5. Resumos complementares */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ListCard title="Próximos prazos" icon={CalendarClock}>
          {data.proximosPrazos.length === 0 ? (
            <Empty text="Nenhum prazo futuro em aberto." />
          ) : (
            data.proximosPrazos.map((deadline) => (
              <Link
                key={deadline.id}
                href={`/painel/processos/${deadline.processId}`}
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {deadline.title}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {deadline.clientName ?? "—"} ·{" "}
                    {deadline.processNumber ?? "Aguardando protocolo"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="text-gray-600">
                    {formatDateBR(deadline.dueDate)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${DEADLINE_META[deadline.status].badge}`}
                  >
                    {DEADLINE_META[deadline.status].label}
                  </span>
                </span>
              </Link>
            ))
          )}
        </ListCard>
        <ListCard title="Próximas audiências" icon={Gavel}>
          {data.proximasAudiencias.length === 0 ? (
            <Empty text="Nenhuma audiência agendada." />
          ) : (
            data.proximasAudiencias.map((hearing) => (
              <Link
                key={hearing.id}
                href={`/painel/processos/${hearing.processId}`}
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {hearing.type}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {hearing.clientName ?? "—"} ·{" "}
                    {hearing.processNumber ?? "Aguardando protocolo"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-gray-600">
                  {formatDateTimeBR(hearing.date)}
                </span>
              </Link>
            ))
          )}
        </ListCard>
        <ListCard title="Agendamentos novos" icon={CalendarDays}>
          {data.agendamentosRecentes.length === 0 ? (
            <Empty text="Nenhum agendamento novo." />
          ) : (
            data.agendamentosRecentes.map((booking) => (
              <Link
                key={booking.id}
                href="/painel/agendamentos?status=NOVO"
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {booking.clientName}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {booking.area ?? "Consulta"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-gray-600">
                  {formatDateBR(booking.preferredDate)} ·{" "}
                  {booking.preferredTime}
                </span>
              </Link>
            ))
          )}
        </ListCard>
        <ListCard title="Leads quentes" icon={Flame}>
          {data.leadsQuentes.length === 0 ? (
            <Empty text="Nenhum lead quente no momento." />
          ) : (
            data.leadsQuentes.map((lead) => (
              <Link
                key={lead.id}
                href={`/painel/crm/${lead.id}`}
                className="-mx-2 flex items-center justify-between gap-2 rounded px-2 py-2 hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-gray-800">
                    {lead.name ?? "Visitante sem nome"}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {lead.area ?? "Área não identificada"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="text-gray-600">
                    {formatInstantDateBR(lead.lastSeenAt)}
                  </span>
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-700">
                    {lead.score}
                  </span>
                </span>
              </Link>
            ))
          )}
        </ListCard>
      </div>

      {/* 6. Publicações/atualizações processuais — final da página, colapsado */}
      <PublicacoesAccordion />

      <p className="text-right text-xs text-gray-400">
        Atualizado em {formatDateTimeBR(data.meta.generatedAt)} ·
        America/Sao_Paulo
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="space-y-5"
      aria-label="Carregando Dashboard"
      aria-busy="true"
    >
      <div className="h-14 animate-pulse rounded-xl bg-gray-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-xl bg-gray-200"
          />
        ))}
      </div>
      <div className="h-52 animate-pulse rounded-xl bg-gray-200" />
    </div>
  );
}

function ExecutiveCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, index) => (
        <div
          key={index}
          className="h-24 animate-pulse rounded-xl bg-gray-200"
        />
      ))}
    </div>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Stat({
  href,
  icon: Icon,
  label,
  title,
  value,
}: {
  href: string;
  icon: IconType;
  label: string;
  title: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      title={title}
      className="rounded-lg p-1 focus-visible:ring-2 focus-visible:ring-primary"
    >
      <p className="flex items-center gap-1 text-xs text-gray-500">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {label}
      </p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </Link>
  );
}

function QuickAction({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: IconType;
  label: string;
}) {
  return (
    <Button asChild size="sm">
      <Link href={href}>
        <Icon className="h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}

function ListCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: IconType;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h2>
      <div className="divide-y divide-gray-100">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-2 text-sm text-gray-500">{text}</p>;
}
