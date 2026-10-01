/**
 * Camada de CASOS (Rodada 4A) — integra o workflow ao ERP: abrir caso a
 * partir do Atendimento, responsáveis (CaseAssignment), tarefas reais
 * (LegalAction) e a conclusão atômica delas. Sem rotas, UI nem RBAC ainda.
 */
export {
  assignCaseRole,
  endCaseAssignment,
  listActiveAssignments,
  normalizeCaseAssignments,
  replaceCaseRole,
  type CaseAssignmentsInput,
  type CasePerson,
  type CaseRoleChangeInput,
  type CaseRoleChangeResult,
} from "./assignments";
export {
  resolveAssigneeFromSnapshot,
  resolveWorkflowAssignee,
  type AssigneeResolution,
} from "./assignee";
export { answerCaseDecision, dispatchCaseSignal } from "./case-signals";
export {
  completeWorkflowTask,
  type CompleteWorkflowTaskInput,
  type CompleteWorkflowTaskResult,
} from "./complete-task";
export { CASE_ROLES, type CaseRole } from "./constants";
export { CaseError, type CaseErrorCode } from "./errors";
export {
  openLegalCase,
  type OpenLegalCaseInput,
  type OpenLegalCaseResult,
} from "./open-case";
export { CASE_EFFECT_HANDLERS, caseRuntimeOptions } from "./registry";
