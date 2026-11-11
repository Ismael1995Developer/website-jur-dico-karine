/**
 * Dashboard — "Acompanhamento processual" (Fase D). Definições e fontes em
 * docs/painel/indicadores.md. ESTOQUE = situação agora (ignora o período);
 * ATIVIDADE = ocorrido dentro do período selecionado.
 *
 * Área (opcional): processos e acordos pela `Process.area`; publicações
 * pela área do processo vinculado (sem processo não têm área); sugestões e
 * movimentos pela área do FLUXO da ação.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { openBalanceWhere } from "@/lib/financeiro/payment-where";
import { dashboardPeriods, toDateOnlyRange } from "./date";
import type { DashboardPeriodRange } from "./period";
import { tenantOrLegacy } from "./scope";

/** Áreas de Process.area que contam juntas (mesmo critério dos fluxos). */
function areaSlugs(area: string | null | undefined): string[] | null {
  const slug = (area ?? "").trim();
  if (!slug) return null;
  if (slug === "criminal" || slug === "penal") return ["criminal", "penal"];
  if (slug === "civil" || slug === "consumidor") return ["civil", "consumidor"];
  return [slug];
}

export const STALE_PROCESS_DAYS = 90;

export interface ProcessTracking {
  area: string | null;
  /** ESTOQUE — processos com status "em_andamento". */
  processosAtivos: number;
  /** ATIVIDADE — publicações importadas (firstSeenAt) no período. */
  novasPublicacoes: number;
  /** ESTOQUE — publicações ainda na caixa (sem processo ou vinculadas). */
  publicacoesAbertas: number;
  /** ESTOQUE — sugestões de etapa aguardando decisão. */
  sugestoesPendentes: number;
  /** ATIVIDADE — ações movidas por regra automática no período (e não
   * desfeitas). */
  movidasAutomaticamente: number;
  /** ESTOQUE — acordos com parcela em aberto. */
  acordosAtivos: number;
  /** ESTOQUE — parcelas de acordo em aberto que vencem nos próximos 30 dias
   * (hoje incluso). */
  parcelasAVencer: number;
  /** ESTOQUE — processos em andamento sem publicação disponibilizada nos
   * últimos 90 dias. */
  processosSemAtualizacao: number;
  lastSync: {
    status: string;
    startedAt: string;
    finishedAt: string | null;
    created: number;
    applied: number;
    errorMessage: string | null;
  } | null;
}

export async function computeProcessTracking(
  range: DashboardPeriodRange,
  tenantId: string,
  area?: string | null,
  now: Date = new Date(),
): Promise<ProcessTracking> {
  const slugs = areaSlugs(area);
  const ownProcess: Prisma.ProcessWhereInput = {
    ...tenantOrLegacy(tenantId),
    ...(slugs ? { area: { in: slugs } } : {}),
  };
  const byProcessArea = slugs ? { process: { area: { in: slugs } } } : {};
  const byPipelineArea: Prisma.PublicationSuggestionWhereInput = slugs
    ? { action: { stage: { pipeline: { area: { in: slugs } } } } }
    : {};
  const inPeriod = { gte: range.start, lt: range.end };
  const periods = dashboardPeriods(now);
  const next30 = toDateOnlyRange({
    gte: periods.todayStart,
    lt: periods.next30Start,
  });
  const staleCutoff = new Date(
    now.getTime() - STALE_PROCESS_DAYS * 24 * 60 * 60 * 1000,
  );
  const agreementScope: Prisma.AgreementWhereInput = {
    tenantId,
    ...(slugs ? { process: { area: { in: slugs } } } : {}),
  };

  const [
    processosAtivos,
    novasPublicacoes,
    publicacoesAbertas,
    sugestoesPendentes,
    movidasAutomaticamente,
    acordosAtivos,
    parcelasAVencer,
    processosSemAtualizacao,
    lastSync,
  ] = await Promise.all([
    prisma.process.count({ where: { ...ownProcess, status: "em_andamento" } }),
    prisma.courtPublication.count({
      where: { firstSeenAt: inPeriod, ...byProcessArea },
    }),
    prisma.courtPublication.count({
      where: { status: { in: ["NOVA", "VINCULADA"] }, ...byProcessArea },
    }),
    prisma.publicationSuggestion.count({
      where: { status: "PENDENTE", ...byPipelineArea },
    }),
    prisma.publicationSuggestion.count({
      where: { status: "APLICADA", appliedAt: inPeriod, ...byPipelineArea },
    }),
    prisma.agreement.count({
      where: {
        ...agreementScope,
        installments: {
          some: { financialEntry: { canceledAt: null, ...openBalanceWhere() } },
        },
      },
    }),
    prisma.agreementInstallment.count({
      where: {
        agreement: agreementScope,
        financialEntry: {
          canceledAt: null,
          dueDate: next30,
          ...openBalanceWhere(),
        },
      },
    }),
    prisma.process.count({
      where: {
        ...ownProcess,
        status: "em_andamento",
        courtPublications: { none: { availableAt: { gte: staleCutoff } } },
      },
    }),
    prisma.integrationSyncRun.findFirst({
      where: { provider: "SIJ" },
      orderBy: { startedAt: "desc" },
      select: {
        status: true,
        startedAt: true,
        finishedAt: true,
        created: true,
        applied: true,
        errorMessage: true,
      },
    }),
  ]);

  return {
    area: slugs ? slugs[0] : null,
    processosAtivos,
    novasPublicacoes,
    publicacoesAbertas,
    sugestoesPendentes,
    movidasAutomaticamente,
    acordosAtivos,
    parcelasAVencer,
    processosSemAtualizacao,
    lastSync: lastSync
      ? {
          ...lastSync,
          startedAt: lastSync.startedAt.toISOString(),
          finishedAt: lastSync.finishedAt?.toISOString() ?? null,
        }
      : null,
  };
}
