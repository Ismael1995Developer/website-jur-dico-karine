/**
 * Capacidades que os nós do bundle Trabalhista v1 declaram na metadata
 * (`{ capability, assigneeRole }`). Só as REALMENTE usadas por algum nó —
 * o teste do bundle garante isso. A metadata nunca leva id de usuário: a
 * Rodada 4 resolve papel (CaseAssignment) → pessoa e capacidade → permissão
 * RBAC. DEADLINE_CONFIRM (confirmar prazo fatal) é operação do módulo de
 * Prazos, não de um nó, por isso não aparece aqui.
 */
import type { AssigneeRole } from "./constants";

export const CAPABILITIES = [
  "CASE_DECIDE",
  "PROCESS_MANAGE",
  "TASK_EXECUTE",
  "LEGAL_DOCUMENT_DRAFT",
  "LEGAL_DOCUMENT_REVIEW",
  "CONTRACT_SIGN",
  "PROCESS_PROTOCOL",
  "HEARING_MANAGE",
  "AGREEMENT_MANAGE",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const CAPABILITY_DESCRIPTIONS: Readonly<Record<Capability, string>> = {
  CASE_DECIDE: "Decisões de condução do caso (seguir ou não seguir).",
  PROCESS_MANAGE:
    "Decisões processuais: resultados, recorrer, destino, execução.",
  TASK_EXECUTE: "Executar tarefas operacionais do caso.",
  LEGAL_DOCUMENT_DRAFT: "Elaborar peças e manifestações.",
  LEGAL_DOCUMENT_REVIEW: "Revisar e aprovar peças.",
  CONTRACT_SIGN: "Preparar a contratação e confirmar a assinatura.",
  PROCESS_PROTOCOL: "Protocolar peças e registrar os dados do protocolo.",
  HEARING_MANAGE: "Preparar e acompanhar audiências.",
  AGREEMENT_MANAGE: "Conduzir acordos e seu descumprimento.",
};

/** Metadata de responsabilidade de um nó (sem ids de pessoa). */
export function responsibility(
  capability: Capability,
  assigneeRole: AssigneeRole,
): { capability: Capability; assigneeRole: AssigneeRole } {
  return { capability, assigneeRole };
}
