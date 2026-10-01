/**
 * Publicação de bundle — parte PURA (Rodada 3D). Nada aqui acessa banco:
 *
 * - `prepareBundlePublication`: valida o bundle de código (validator do
 *   bundle + compileWorkflowDefinition de cada definition) e calcula o
 *   checksum OFICIAL (computeDefinitionChecksum — o mesmo que o runtime
 *   confere em compileStoredDefinition). Só a definition canônica entra no
 *   checksum; id, status, publishedAt e publishedById não.
 * - `classifyBundleState`: compara as linhas encontradas no banco com o
 *   esperado e decide o que o publisher pode fazer. A unidade é o BUNDLE:
 *   ou as N definitions batem, ou nada é escrito.
 */
import type { WorkflowDefinition } from "@prisma/client";
import { compileWorkflowDefinition } from "../definition/compile";
import { computeDefinitionChecksum } from "../definition/versioning";
import { WorkflowDefinitionError } from "../engine/errors";
import type {
  BundleIssue,
  WorkflowBundle,
} from "../templates/trabalhista/bundle-validator";
import { WorkflowPublishError } from "./errors";

/** Colunas da linha que o bundle de código não carrega. Fazem parte da
 * identidade publicada (imutáveis após PUBLISHED), mas não do checksum. */
export interface DefinitionRowIdentity {
  area: string;
  name: string;
}

export interface BundlePublication {
  bundle: WorkflowBundle;
  /** Validação estática do bundle (ex.: validateTrabalhistaBundle). */
  validate: (bundle: WorkflowBundle) => BundleIssue[];
  /** area/name de cada definition, por key — exatamente as keys do bundle. */
  rows: Readonly<Record<string, DefinitionRowIdentity>>;
}

/** Linha que o código manda existir no banco. */
export interface ExpectedDefinition {
  key: string;
  version: number;
  area: string;
  name: string;
  engineVersion: number;
  definition: unknown;
  checksum: string;
}

export interface PublishIssue {
  code: string;
  message: string;
  definitionKey?: string;
  path?: string;
}

function rowIdentityIssues(publication: BundlePublication): PublishIssue[] {
  const keys = new Set(publication.bundle.definitions.map((def) => def.key));
  const issues: PublishIssue[] = [];
  for (const key of keys) {
    const row = publication.rows[key];
    if (!row?.area?.trim() || !row?.name?.trim()) {
      issues.push({
        code: "ROW_IDENTITY_MISSING",
        definitionKey: key,
        message: `"${key}" sem area/name de publicação.`,
      });
    }
  }
  for (const key of Object.keys(publication.rows)) {
    if (!keys.has(key)) {
      issues.push({
        code: "ROW_IDENTITY_UNKNOWN",
        definitionKey: key,
        message: `area/name declarados para "${key}", que não está no bundle.`,
      });
    }
  }
  return issues;
}

function validationError(
  bundle: WorkflowBundle,
  issues: PublishIssue[],
): WorkflowPublishError {
  const summary = issues
    .slice(0, 5)
    .map((issue) => `[${issue.code}] ${issue.message}`)
    .join(" ");
  return new WorkflowPublishError(
    "BUNDLE_VALIDATION_ERROR",
    `Bundle "${bundle.name}" v${bundle.version} inválido (${issues.length} problema(s)): ${summary}`,
    { bundle: bundle.name, version: bundle.version, issues },
  );
}

/**
 * Passos 1–4 da publicação, sem banco: valida o bundle inteiro, compila cada
 * definition e calcula o checksum oficial. Qualquer problema ⇒
 * BUNDLE_VALIDATION_ERROR antes de o publisher abrir transação.
 */
export function prepareBundlePublication(
  publication: BundlePublication,
): ExpectedDefinition[] {
  const { bundle } = publication;
  const issues: PublishIssue[] = [
    ...publication.validate(bundle),
    ...rowIdentityIssues(publication),
  ];
  if (issues.length > 0) throw validationError(bundle, issues);

  return bundle.definitions.map((def) => {
    const checksum = computeDefinitionChecksum(def.definition);
    try {
      // Mesma porta do runtime, agora com o checksum que será gravado.
      compileWorkflowDefinition({ ...def, checksum });
    } catch (error) {
      if (!(error instanceof WorkflowDefinitionError)) throw error;
      throw validationError(bundle, [
        { code: error.code, message: error.message, definitionKey: def.key },
      ]);
    }
    const { area, name } = publication.rows[def.key];
    return {
      key: def.key,
      version: def.version,
      area,
      name,
      engineVersion: def.engineVersion,
      definition: def.definition,
      checksum,
    };
  });
}

/** O que o publisher lê de cada linha existente. */
export type StoredDefinition = Pick<
  WorkflowDefinition,
  | "id"
  | "key"
  | "version"
  | "area"
  | "name"
  | "status"
  | "engineVersion"
  | "definition"
  | "checksum"
  | "publishedAt"
  | "publishedById"
>;

export type DivergentField =
  | "definition"
  | "checksum"
  | "engineVersion"
  | "area"
  | "name";

export interface RowSummary {
  id: number;
  key: string;
  status: string;
}

export interface Divergence extends RowSummary {
  fields: readonly DivergentField[];
}

export type BundleState =
  /** Nenhuma definition do bundle nesta versão ⇒ publicar. */
  | { kind: "EMPTY" }
  /** As N PUBLISHED e idênticas ao código ⇒ ALREADY_PUBLISHED. */
  | { kind: "ALL_PUBLISHED"; rows: StoredDefinition[] }
  /** As N DRAFT e idênticas ao código ⇒ publicar as N juntas. */
  | { kind: "ALL_DRAFT"; rows: StoredDefinition[] }
  | { kind: "VERSION_CONFLICT"; divergences: readonly Divergence[] }
  | {
      kind: "PARTIAL";
      present: readonly RowSummary[];
      missing: readonly string[];
    }
  | {
      kind: "RETIRED";
      present: readonly RowSummary[];
      retired: readonly string[];
    };

/** Onde a linha do banco difere do código. DRAFT não tem checksum
 * autoritativo (é gravado na publicação): vale só o do conteúdo. */
export function divergentFields(
  expected: ExpectedDefinition,
  row: StoredDefinition,
): DivergentField[] {
  const fields: DivergentField[] = [];
  if (computeDefinitionChecksum(row.definition) !== expected.checksum) {
    fields.push("definition");
  }
  if (row.status !== "DRAFT" && row.checksum !== expected.checksum) {
    fields.push("checksum");
  }
  if (row.engineVersion !== expected.engineVersion)
    fields.push("engineVersion");
  if (row.area !== expected.area) fields.push("area");
  if (row.name !== expected.name) fields.push("name");
  return fields;
}

const summarize = (row: StoredDefinition): RowSummary => ({
  id: row.id,
  key: row.key,
  status: row.status,
});

/**
 * Precedência: conflito de conteúdo (nunca sobrescrever) > parcial > RETIRED
 * (nunca reativar) > todas PUBLISHED > todas DRAFT > mistura (parcial).
 * `rows` são as linhas das keys do bundle nesta versão, em qualquer ordem;
 * as devolvidas seguem a ordem do bundle.
 */
export function classifyBundleState(
  expected: readonly ExpectedDefinition[],
  rows: readonly StoredDefinition[],
): BundleState {
  if (rows.length === 0) return { kind: "EMPTY" };
  const byKey = new Map(rows.map((row) => [row.key, row]));

  const divergences: Divergence[] = [];
  for (const exp of expected) {
    const row = byKey.get(exp.key);
    const fields = row ? divergentFields(exp, row) : [];
    if (row && fields.length > 0)
      divergences.push({ ...summarize(row), fields });
  }
  if (divergences.length > 0) return { kind: "VERSION_CONFLICT", divergences };

  const ordered = expected.flatMap((exp) => byKey.get(exp.key) ?? []);
  const present = ordered.map(summarize);
  const missing = expected
    .filter((exp) => !byKey.has(exp.key))
    .map((exp) => exp.key);
  if (missing.length > 0) return { kind: "PARTIAL", present, missing };

  const retired = ordered.filter((row) => row.status === "RETIRED");
  if (retired.length > 0) {
    return { kind: "RETIRED", present, retired: retired.map((row) => row.key) };
  }
  if (ordered.every((row) => row.status === "PUBLISHED")) {
    return { kind: "ALL_PUBLISHED", rows: ordered };
  }
  if (ordered.every((row) => row.status === "DRAFT")) {
    return { kind: "ALL_DRAFT", rows: ordered };
  }
  return { kind: "PARTIAL", present, missing: [] };
}

type RejectedState = Extract<
  BundleState,
  { kind: "VERSION_CONFLICT" | "PARTIAL" | "RETIRED" }
>;

/** Estados que o publisher recusa, sem escrita, como erro explícito. */
export function bundleStateError(
  bundle: Pick<WorkflowBundle, "name" | "version">,
  state: RejectedState,
): WorkflowPublishError {
  const label = `Bundle "${bundle.name}" v${bundle.version}`;
  const base = { bundle: bundle.name, version: bundle.version };
  switch (state.kind) {
    case "VERSION_CONFLICT":
      return new WorkflowPublishError(
        "BUNDLE_VERSION_CONFLICT",
        `${label}: o banco já tem ${state.divergences
          .map(
            (d) => `"${d.key}" (${d.status}; difere em ${d.fields.join(", ")})`,
          )
          .join(
            ", ",
          )} com conteúdo diferente do código. Nada foi sobrescrito — mudança de definition exige versão nova.`,
        { ...base, divergences: state.divergences },
      );
    case "PARTIAL":
      return new WorkflowPublishError(
        "BUNDLE_PARTIAL_STATE",
        state.missing.length > 0
          ? `${label}: só parte do bundle existe no banco (faltam ${state.missing.join(", ")}). Nada foi criado — o bundle é publicado inteiro ou não é publicado.`
          : `${label}: definitions em status misturados (${state.present
              .map((row) => `${row.key}=${row.status}`)
              .join(", ")}). Nada foi alterado.`,
        { ...base, present: state.present, missing: state.missing },
      );
    case "RETIRED":
      return new WorkflowPublishError(
        "BUNDLE_RETIRED",
        `${label} está retirado (${state.retired.join(", ")} RETIRED). O publisher não reativa versão retirada — casos novos exigem versão nova.`,
        { ...base, present: state.present, retired: state.retired },
      );
  }
}
