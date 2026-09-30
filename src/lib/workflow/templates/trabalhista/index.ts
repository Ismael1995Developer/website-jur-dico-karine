/**
 * Bundle Trabalhista v1 (Rodada 3C) — definitions como código, catálogos e
 * validação. Nada aqui publica no banco (Rodada 3D) nem integra módulos
 * reais (Rodada 4).
 */
export { AUDIENCIA_DEFINITION } from "./audiencia";
export {
  TRABALHISTA_BUNDLE,
  TRABALHISTA_CATALOGS,
  validateTrabalhistaBundle,
} from "./bundle";
export {
  BUNDLE_ISSUE_CODES,
  collectBundleUsage,
  validateWorkflowBundle,
  type BundleCatalogs,
  type BundleIssue,
  type BundleIssueCode,
  type WorkflowBundle,
} from "./bundle-validator";
export {
  CAPABILITIES,
  CAPABILITY_DESCRIPTIONS,
  type Capability,
} from "./capabilities";
export * from "./constants";
export {
  DOMAIN_EVENTS,
  JUDICIAL_EVENTS,
  JUDICIAL_EVENTS_FOR_TRIAGE,
  type DomainEventType,
  type JudicialEventType,
} from "./events";
export { PERICIA_DEFINITION } from "./pericia";
export { RECURSO_DEFINITION } from "./recurso";
export { TRABALHISTA_DEFINITION } from "./trabalhista";
