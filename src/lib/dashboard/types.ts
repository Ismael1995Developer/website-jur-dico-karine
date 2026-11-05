import type { DeadlineStatus } from "@/lib/processos/deadline-status";

export interface DashboardKpis {
  clientesAtivos: number;
  processosAtivos: number;
  prazos7dias: number;
  prazosVencidos: number;
  audienciasProximas: number;
  leadsQuentes: number;
  agendamentosNovos: number;
}

export interface DashboardFinance {
  aReceber: number;
  recebido: number;
  aPagar: number;
  saldo: number;
  vencido: number;
  /** Receita líquida do escritório que VENCE no mês corrente (paga ou não) —
   * único indicador daqui que enxerga parcela de acordo ainda não recebida. */
  previstoMes: number;
}

export interface DashboardDeadlineItem {
  id: number;
  title: string;
  dueDate: string;
  status: DeadlineStatus;
  processId: number;
  processNumber: string | null;
  clientName: string | null;
}

export interface DashboardHearingItem {
  id: number;
  date: string;
  type: string;
  processId: number;
  processNumber: string | null;
  clientName: string | null;
}

export interface DashboardBookingItem {
  id: number;
  clientName: string;
  area: string | null;
  preferredDate: string;
  preferredTime: string;
  createdAt: string;
}

export interface DashboardLeadItem {
  id: number;
  name: string | null;
  temperature: string;
  score: number;
  area: string | null;
  lastSeenAt: string;
}

export interface DashboardFoco {
  prazos: number;
  audiencias: number;
  atendimentos: number;
  agendamentos: number;
  /** Reuniões, perícias e outros compromissos da Agenda (inclui Google). */
  compromissos: number;
  acoes: number;
  /** Processos em pré-processo (aguardando protocolo/CNJ). */
  protocolosPendentes: number;
  /** Lembretes (EntityReminder) vencidos e não resolvidos, de todo o escritório. */
  lembretesVencidos: number;
}

export interface DashboardMes {
  novosClientes: number;
  atendimentos: number;
  recebido: number;
  processos: number;
  acoes: number;
  acordos: number;
}

export interface DashboardMeta {
  generatedAt: string;
  timeZone: "America/Sao_Paulo";
  periods: {
    today: string;
    monthStart: string;
    monthEnd: string;
    next7End: string;
    next30End: string;
  };
}

export interface DashboardData {
  meta: DashboardMeta;
  kpis: DashboardKpis;
  finance: DashboardFinance;
  foco: DashboardFoco;
  mes: DashboardMes;
  proximosPrazos: DashboardDeadlineItem[];
  proximasAudiencias: DashboardHearingItem[];
  agendamentosRecentes: DashboardBookingItem[];
  leadsQuentes: DashboardLeadItem[];
}
