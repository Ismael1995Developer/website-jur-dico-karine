/**
 * Tipos do módulo Atendimentos (ERP — Fase H). Fluxo de intake guiado que
 * cadastra Cliente (+ Processo/Financeiro opcionais) e registra a consulta.
 */

/** Tipo de campo de uma pergunta de checklist. */
export type ChecklistFieldType =
  | "text"
  | "textarea"
  | "boolean"
  | "select"
  | "date"
  | "number";

/** Pergunta de um checklist de atendimento (definida por área, fixa no código). */
export interface ChecklistQuestion {
  id: string;
  label: string;
  type: ChecklistFieldType;
  options?: string[];
  help?: string;
}

/** Respostas do checklist: id da pergunta → valor. */
export type AttendanceAnswers = Record<string, string | number | boolean>;

export interface AttendanceDTO {
  id: number;
  clientId: number;
  clientName: string | null;
  area: string;
  status: string;
  summary: string | null;
  answers: AttendanceAnswers | null;
  estimatedValue: number | null;
  notes: string | null;
  processId: number | null;
  processNumber: string | null;
  /** Fase 1.1/1.2 — escopo RBAC ASSIGNED/DEPARTMENT (antes sem campo de
   * responsável real, ver docs/legispro/MULTITENANCY_SECURITY.md). */
  responsibleLawyerId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceListFilters {
  clientId?: number;
  area?: string;
  from?: string;
  to?: string;
  page?: number;
}

export interface AttendanceListResult {
  total: number;
  page: number;
  pageSize: number;
  attendances: AttendanceDTO[];
}
