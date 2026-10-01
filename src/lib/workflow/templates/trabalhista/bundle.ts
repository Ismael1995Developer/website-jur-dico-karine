/**
 * Bundle Trabalhista v1: as quatro definitions publicadas JUNTAS (Rodada
 * 3D) e os catálogos contra os quais são validadas. Ainda não vai para o
 * banco — aqui é só código.
 */
import { AUDIENCIA_DEFINITION } from "./audiencia";
import {
  validateWorkflowBundle,
  type BundleCatalogs,
  type BundleIssue,
  type WorkflowBundle,
} from "./bundle-validator";
import { CAPABILITIES } from "./capabilities";
import {
  ASSIGNEE_ROLES,
  DEFINITION_KEYS,
  TRABALHISTA_BUNDLE_VERSION,
} from "./constants";
import {
  DOMAIN_EVENTS,
  JUDICIAL_EVENTS,
  JUDICIAL_EVENTS_FOR_TRIAGE,
} from "./events";
import { PERICIA_DEFINITION } from "./pericia";
import { RECURSO_DEFINITION } from "./recurso";
import { TRABALHISTA_DEFINITION } from "./trabalhista";

export const TRABALHISTA_BUNDLE: WorkflowBundle = {
  name: "trabalhista",
  version: TRABALHISTA_BUNDLE_VERSION,
  rootKey: DEFINITION_KEYS.TRABALHISTA,
  definitions: [
    TRABALHISTA_DEFINITION,
    PERICIA_DEFINITION,
    RECURSO_DEFINITION,
    AUDIENCIA_DEFINITION,
  ],
};

export const TRABALHISTA_CATALOGS: BundleCatalogs = {
  capabilities: CAPABILITIES,
  assigneeRoles: ASSIGNEE_ROLES,
  judicialEvents: JUDICIAL_EVENTS,
  judicialEventsForTriage: JUDICIAL_EVENTS_FOR_TRIAGE,
  domainEvents: DOMAIN_EVENTS,
};

export function validateTrabalhistaBundle(
  bundle: WorkflowBundle = TRABALHISTA_BUNDLE,
): BundleIssue[] {
  return validateWorkflowBundle(bundle, TRABALHISTA_CATALOGS);
}
