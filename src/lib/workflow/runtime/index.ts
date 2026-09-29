/**
 * API pública do runtime do workflow (Rodada 2B). Nada aqui é chamado pela
 * aplicação ainda — a integração com Atendimento/Contratos/Processos e os
 * handlers reais dos módulos entram na Rodada 4.
 */
export { dispatchWorkflow } from "./dispatch";
export {
  createEffectRegistry,
  PENDING_INTEGRATION_EFFECTS,
  WORKFLOW_DOMAIN_HANDLERS,
} from "./effect-registry";
export { WorkflowRuntimeError, type WorkflowRuntimeErrorCode } from "./errors";
export {
  ingestJudicialEvent,
  JUDICIAL_EVENT_STATUS,
  type IngestJudicialEventInput,
  type IngestJudicialEventResult,
} from "./judicial-events";
export { startWorkflowInstance } from "./start";
export { MAX_SUBFLOW_END_PROPAGATIONS } from "./subflow-end";
export type {
  DispatchInput,
  DispatchResult,
  EffectContext,
  EffectHandler,
  EffectHandlerRegistry,
  EffectOutcome,
  EffectTarget,
  RuntimeOptions,
  StartResult,
  StartWorkflowInput,
  SubflowEndPropagation,
} from "./types";
