import type { RentabilidadePeriodRange } from "./period";
import type { MarketingChannel } from "@/lib/marketing/channels";

/** Filtros da área de Rentabilidade — o período é obrigatório (ver
 * `./period.ts`: mês/trimestre/ano reaproveitam `resolveDashboardPeriod`,
 * Épico 03); o resto é opcional e cada endpoint aplica só os que fazem
 * sentido para ele. */
export interface RentabilidadeFilters {
  responsibleId?: number;
  area?: string;
  clientId?: number;
  processId?: number;
  channel?: MarketingChannel;
}

/** Receita já separada em honorários/sucumbência/outras. `honorarios` e
 * `sucumbencia` são BRUTOS; `parceiros` é a participação dos advogados
 * parceiros e `total` = honorarios+sucumbencia+outras-parceiros, ou seja, a
 * receita REAL do escritório (nunca o valor bruto de acordo/causa, nunca
 * dinheiro que só transita). Ver `splitOfficeRevenue` em repository.ts. */
export interface RevenueSplit {
  honorarios: number;
  sucumbencia: number;
  outras: number;
  parceiros: number;
  total: number;
}

export interface ProfitabilitySummaryDTO {
  period: RentabilidadePeriodRange;
  /** Receita LÍQUIDA do escritório (já sem repasse ao cliente e sem a
   * participação dos parceiros) — é ela que alimenta resultado e margem. */
  receita: number;
  /** Receita antes da participação dos parceiros. */
  receitaBruta: number;
  /** Quanto da receita bruta pertence aos advogados parceiros. */
  participacaoParceiros: number;
  receitaAnterior: number;
  despesas: number;
  resultado: number;
  margem: number | null;
  honorariosRecebidos: number;
  sucumbenciaRecebida: number;
  ticketMedioContrato: number | null;
  ltvMedio: number | null;
  novosClientes: number;
  novosClientesAnterior: number;
  contratosFechados: number;
  contratosFechadosAnterior: number;
  cac: number | null;
  cpl: number | null;
  investimentoMarketing: number;
  roas: number | null;
  honorarios: { previsto: number; recebido: number; percentual: number | null };
  sucumbencia: {
    previsto: number;
    recebido: number;
    percentual: number | null;
  };
  /** Participação dos parceiros sobre os honorários que VENCEM no período —
   * mesmo eixo (competência) de `honorarios`/`sucumbencia`. */
  parceiros: {
    previsto: number;
    recebido: number;
    percentual: number | null;
  };
}

export interface ClientProfitabilityRow {
  clientId: number;
  clientName: string;
  contracts: number;
  processes: number;
  receita: number;
  honorarios: number;
  sucumbencia: number;
  despesas: number;
  resultado: number;
  ticketMedio: number | null;
  ltva: number;
  origem: MarketingChannel | null;
  ultimaReceitaEm: string | null;
}

export interface ClientProfitabilityDetail {
  clientId: number;
  clientName: string;
  resumo: {
    receitaTotal: number;
    resultado: number;
    ltva: number;
    ticketMedio: number | null;
    contratos: number;
    processos: number;
  };
  origem: {
    channel: MarketingChannel | null;
    campaign: string | null;
    leadId: number | null;
    acquiredAt: string | null;
  };
  receitas: RevenueSplit;
  despesas: {
    custas: number;
    administrativas: number;
    outras: number;
    total: number;
  };
  processos: {
    processId: number;
    processNumber: string | null;
    receita: number;
    despesa: number;
    resultado: number;
  }[];
  acordos: {
    agreementId: number;
    agreementNumber: string;
    honorarios: number;
    sucumbencia: number;
    valorCliente: number;
  }[];
  historico: {
    date: string;
    type: "receita" | "despesa";
    description: string;
    amount: number;
  }[];
}

export interface ProcessProfitabilityRow {
  processId: number;
  processNumber: string | null;
  clientId: number;
  clientName: string;
  area: string;
  responsibleName: string | null;
  receita: number;
  honorarios: number;
  sucumbencia: number;
  despesas: number;
  resultado: number;
  margem: number | null;
  status: string;
}

export interface ProcessProfitabilityDetail extends ProcessProfitabilityRow {
  claimValue: number | null;
  agreementsValue: number;
  honorariosPrevisto: number;
  sucumbenciaPrevisto: number;
  clientReceived: number;
}

export interface ChannelPerformanceRow {
  channel: MarketingChannel;
  investimento: number;
  leads: number;
  cpl: number | null;
  clientes: number;
  cac: number | null;
  contratos: number;
  conversao: number | null;
  receita: number;
  roas: number | null;
  ltvMedio: number | null;
}

export interface LeadSourceRow {
  channel: MarketingChannel;
  leads: number;
  quentes: number;
  mornos: number;
  frios: number;
  clientes: number;
  contratos: number;
  conversao: number | null;
  receita: number;
  ltv: number | null;
}

export interface AcquisitionFunnelStep {
  label: string;
  count: number;
  conversionFromPrevious: number | null;
}

export interface RevenueSeriesPoint {
  year: number;
  month: number;
  honorarios: number;
  sucumbencia: number;
  receita: number;
  despesas: number;
  resultado: number;
}

export interface DataQualityDTO {
  score: number | null;
  leadsSemOrigem: number;
  clientesSemOrigem: number;
  contratosSemLead: number;
  receitasSemCliente: number;
  processosSemCliente: number;
}

/**
 * Performance por campanha Meta (Épico 26). `investimento`/`impressoes`/
 * `alcance`/`cliques`/`leadsMeta`/`cpl` vêm direto do insight sincronizado —
 * sempre confiáveis. `leadsCrm`/`clientes`/`contratos`/`receita`/`cac`/`roas`
 * dependem de atribuição por UTM (`utm_campaign` batendo com o id/nome da
 * campanha) — quando NENHUM lead do período bate com NENHUMA campanha,
 * `atribuicaoDisponivel` é `false` e esses campos vêm `null` (não zero: "sem
 * dado", não "zero clientes" — Épico 62, não prometer o que não temos).
 */
export interface MetaCampaignPerformanceRow {
  campaignId: number;
  externalCampaignId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  investimento: number;
  impressoes: number;
  alcance: number;
  cliques: number;
  leadsMeta: number;
  cpl: number | null;
  leadsCrm: number | null;
  clientes: number | null;
  contratos: number | null;
  receita: number | null;
  cac: number | null;
  roas: number | null;
  atribuicaoDisponivel: boolean;
}

/** Drill-down ad set/ad de uma campanha (Épico 27) — buscado ao vivo na
 * Meta, sob demanda; não persistido historicamente. */
export interface MetaCampaignDrillDownRow {
  level: "adset" | "ad";
  externalId: string;
  name: string;
  status: string | null;
  effectiveStatus: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  leadsMeta: number;
}
