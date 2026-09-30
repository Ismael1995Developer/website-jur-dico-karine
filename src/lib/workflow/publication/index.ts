/**
 * Publicação versionada de bundles de workflow (Rodada 3D). Nada aqui é
 * chamado pela aplicação: só o script local (prisma/
 * publish-workflow-trabalhista.ts) e os testes.
 */
export {
  PublishArgsError,
  PublishTargetError,
  assertConfirmedDatabase,
  databaseNameOf,
  formatPublishError,
  formatPublishResult,
  parsePublishArgs,
  runPublishCli,
  type PublishCliDeps,
} from "./cli";
export { WorkflowPublishError, type WorkflowPublishErrorCode } from "./errors";
export {
  classifyBundleState,
  prepareBundlePublication,
  type BundlePublication,
  type BundleState,
  type DefinitionRowIdentity,
  type ExpectedDefinition,
} from "./plan";
export {
  publishWorkflowBundle,
  type PublishBundleOptions,
  type PublishBundleResult,
  type PublishedDefinitionSummary,
} from "./publish";
export {
  TRABALHISTA_PUBLICATION,
  publishTrabalhistaBundle,
} from "./trabalhista";
