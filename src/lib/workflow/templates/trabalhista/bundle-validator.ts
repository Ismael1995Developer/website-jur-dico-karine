/**
 * Validação ESTÁTICA de um bundle de definitions (além do compile de cada
 * uma: schema + grafo + engineVersion). Só consistência entre as
 * definitions e os catálogos — nada de banco, usuário, permissão real,
 * Process, Agreement ou Hearing.
 *
 * - mesma `version` (e engineVersion) em todas; key única;
 * - todo subfluxo referenciado (nó SUBFLOW ou SPAWN_SUBFLOW) está no
 *   bundle. A referência não leva versão: o runtime usa a MESMA versão do
 *   pai, então "estar no bundle" = "existir na mesma versão";
 * - metadata de responsabilidade: TASK/DECISION precisam de
 *   `{ capability, assigneeRole }` do catálogo; nenhum outro campo (ex.:
 *   id de usuário) é aceito;
 * - eventos usados pertencem ao catálogo (e os de triagem nunca são
 *   aplicados por transição);
 * - filtros de SUBFLOW_ENDED apontam para subflowKey disparado e para
 *   `outcome` que existe como closeReason de algum END do filho;
 * - nenhuma definition órfã (todas alcançáveis a partir da raiz).
 */
import {
  compileWorkflowDefinition,
  type WorkflowDefinitionInput,
} from "../../definition/compile";
import {
  parseWorkflowGraph,
  type EffectTemplate,
  type WorkflowGraph,
} from "../../definition/schema";
import { WorkflowDefinitionError } from "../../engine/errors";

export interface WorkflowBundle {
  name: string;
  version: number;
  /** key da definition do caso raiz. */
  rootKey: string;
  definitions: readonly WorkflowDefinitionInput[];
}

export interface BundleCatalogs {
  capabilities: readonly string[];
  assigneeRoles: readonly string[];
  judicialEvents: readonly string[];
  /** Conhecidos, mas NUNCA aplicados por transição (vão para revisão). */
  judicialEventsForTriage: readonly string[];
  domainEvents: readonly string[];
}

export const BUNDLE_ISSUE_CODES = [
  "DEFINITION_INVALID",
  "VERSION_MISMATCH",
  "ENGINE_VERSION_MISMATCH",
  "DUPLICATE_KEY",
  "ROOT_MISSING",
  "SUBFLOW_REF_MISSING",
  "MISSING_RESPONSIBILITY",
  "UNKNOWN_CAPABILITY",
  "UNKNOWN_ASSIGNEE_ROLE",
  "UNKNOWN_METADATA_FIELD",
  "UNKNOWN_JUDICIAL_EVENT",
  "TRIAGE_EVENT_APPLIED",
  "UNKNOWN_DOMAIN_EVENT",
  "UNKNOWN_SUBFLOW_KEY",
  "UNKNOWN_SUBFLOW_OUTCOME",
  "ORPHAN_DEFINITION",
] as const;
export type BundleIssueCode = (typeof BUNDLE_ISSUE_CODES)[number];

export interface BundleIssue {
  code: BundleIssueCode;
  message: string;
  definitionKey?: string;
  path?: string;
}

const NEEDS_RESPONSIBILITY = new Set(["TASK", "DECISION"]);
const METADATA_FIELDS = new Set(["capability", "assigneeRole"]);

interface SubflowRef {
  definitionKey: string;
  subflowKey: string;
  path: string;
}

type Spawn = Extract<EffectTemplate, { kind: "SPAWN_SUBFLOW" }>;

/** Todas as referências a subfluxo de um grafo (nó SUBFLOW + SPAWN). */
export function subflowRefsOf(graph: WorkflowGraph): SubflowRef[] {
  const refs: SubflowRef[] = [];
  const fromEffects = (
    effects: readonly EffectTemplate[] | undefined,
    path: string,
  ) =>
    (effects ?? []).forEach((effect, index) => {
      if (effect.kind === "SPAWN_SUBFLOW") {
        const { definitionKey, subflowKey } = (effect as Spawn).subflow;
        refs.push({ definitionKey, subflowKey, path: `${path}.${index}` });
      }
    });
  graph.nodes.forEach((node, n) => {
    const base = `nodes.${n}`;
    if (node.type === "SUBFLOW") {
      const { definitionKey, subflowKey } = node.subflow;
      refs.push({ definitionKey, subflowKey, path: `${base}.subflow` });
    }
    fromEffects(node.onEnter, `${base}.onEnter`);
    (node.transitions ?? []).forEach((t, i) =>
      fromEffects(t.effects, `${base}.transitions.${i}.effects`),
    );
    if (node.type === "DECISION") {
      node.options.forEach((o, i) =>
        fromEffects(o.effects, `${base}.options.${i}.effects`),
      );
    }
  });
  (graph.globalTransitions ?? []).forEach((g, i) =>
    fromEffects(g.effects, `globalTransitions.${i}.effects`),
  );
  return refs;
}

interface EventUse {
  trigger: "JUDICIAL_EVENT" | "DOMAIN_EVENT";
  event: string;
  path: string;
}

function eventUsesOf(graph: WorkflowGraph): EventUse[] {
  const uses: EventUse[] = [];
  const add = (on: string, event: string | undefined, path: string) => {
    if ((on === "JUDICIAL_EVENT" || on === "DOMAIN_EVENT") && event) {
      uses.push({ trigger: on, event, path });
    }
  };
  graph.nodes.forEach((node, n) =>
    (node.transitions ?? []).forEach((t, i) =>
      add(t.on, t.event, `nodes.${n}.transitions.${i}`),
    ),
  );
  (graph.globalTransitions ?? []).forEach((g, i) =>
    add(g.on, g.event, `globalTransitions.${i}`),
  );
  return uses;
}

const closeReasonsOf = (graph: WorkflowGraph): Set<string> =>
  new Set(
    graph.nodes.flatMap((node) =>
      node.type === "END" && node.closeReason ? [node.closeReason] : [],
    ),
  );

/** Capacidades e eventos de fato usados pelo bundle (para manter os
 * catálogos honestos: nada no catálogo sem uso). */
export function collectBundleUsage(bundle: WorkflowBundle) {
  const capabilities = new Set<string>();
  const judicialEvents = new Set<string>();
  const domainEvents = new Set<string>();
  for (const def of bundle.definitions) {
    const parsed = parseWorkflowGraph(def.definition);
    if (!parsed.success) continue;
    for (const node of parsed.graph.nodes) {
      const capability = node.metadata?.capability;
      if (typeof capability === "string") capabilities.add(capability);
    }
    for (const use of eventUsesOf(parsed.graph)) {
      (use.trigger === "JUDICIAL_EVENT" ? judicialEvents : domainEvents).add(
        use.event,
      );
    }
  }
  return { capabilities, judicialEvents, domainEvents };
}

function checkMetadata(
  graph: WorkflowGraph,
  catalogs: BundleCatalogs,
  push: (issue: Omit<BundleIssue, "definitionKey">) => void,
) {
  graph.nodes.forEach((node, n) => {
    const path = `nodes.${n}.metadata`;
    const metadata = node.metadata;
    if (!metadata) {
      if (NEEDS_RESPONSIBILITY.has(node.type)) {
        push({
          code: "MISSING_RESPONSIBILITY",
          message: `${node.type} "${node.key}" precisa de metadata { capability, assigneeRole }.`,
          path,
        });
      }
      return;
    }
    for (const field of Object.keys(metadata)) {
      if (!METADATA_FIELDS.has(field)) {
        push({
          code: "UNKNOWN_METADATA_FIELD",
          message: `Nó "${node.key}": metadata.${field} não é permitido (só capability e assigneeRole; nunca ids de pessoa).`,
          path: `${path}.${field}`,
        });
      }
    }
    const { capability, assigneeRole } = metadata;
    if (NEEDS_RESPONSIBILITY.has(node.type) && (!capability || !assigneeRole)) {
      push({
        code: "MISSING_RESPONSIBILITY",
        message: `${node.type} "${node.key}" precisa de capability E assigneeRole.`,
        path,
      });
    }
    if (
      capability !== undefined &&
      !catalogs.capabilities.includes(String(capability))
    ) {
      push({
        code: "UNKNOWN_CAPABILITY",
        message: `Nó "${node.key}": capability "${String(capability)}" fora do catálogo.`,
        path: `${path}.capability`,
      });
    }
    if (
      assigneeRole !== undefined &&
      !catalogs.assigneeRoles.includes(String(assigneeRole))
    ) {
      push({
        code: "UNKNOWN_ASSIGNEE_ROLE",
        message: `Nó "${node.key}": assigneeRole "${String(assigneeRole)}" inválido.`,
        path: `${path}.assigneeRole`,
      });
    }
  });
}

function checkEvents(
  graph: WorkflowGraph,
  catalogs: BundleCatalogs,
  push: (issue: Omit<BundleIssue, "definitionKey">) => void,
) {
  for (const use of eventUsesOf(graph)) {
    if (use.trigger === "DOMAIN_EVENT") {
      if (!catalogs.domainEvents.includes(use.event)) {
        push({
          code: "UNKNOWN_DOMAIN_EVENT",
          message: `DomainEvent "${use.event}" fora do catálogo.`,
          path: use.path,
        });
      }
    } else if (catalogs.judicialEventsForTriage.includes(use.event)) {
      push({
        code: "TRIAGE_EVENT_APPLIED",
        message: `JudicialEvent "${use.event}" é de triagem (revisão humana) e não pode ser aplicado por transição.`,
        path: use.path,
      });
    } else if (!catalogs.judicialEvents.includes(use.event)) {
      push({
        code: "UNKNOWN_JUDICIAL_EVENT",
        message: `JudicialEvent "${use.event}" fora do catálogo.`,
        path: use.path,
      });
    }
  }
}

/** Filtros de SUBFLOW_ENDED (subflowKey/outcome) contra o que o grafo
 * dispara e os closeReason dos filhos. */
function checkSubflowEndedFilters(
  graph: WorkflowGraph,
  graphs: ReadonlyMap<string, WorkflowGraph>,
  push: (issue: Omit<BundleIssue, "definitionKey">) => void,
) {
  const refs = subflowRefsOf(graph);
  const outcomesOf = (childKeys: string[]) =>
    new Set(
      childKeys.flatMap((key) => {
        const child = graphs.get(key);
        return child ? [...closeReasonsOf(child)] : [];
      }),
    );
  const checkOutcome = (
    outcome: string | undefined,
    childKeys: string[],
    path: string,
  ) => {
    if (!outcome) return;
    if (childKeys.some((key) => !graphs.has(key))) return; // já reportado
    if (!outcomesOf(childKeys).has(outcome)) {
      push({
        code: "UNKNOWN_SUBFLOW_OUTCOME",
        message: `outcome "${outcome}" não é closeReason de nenhum END de ${childKeys.join(", ")}.`,
        path,
      });
    }
  };

  graph.nodes.forEach((node, n) => {
    if (node.type !== "SUBFLOW") return;
    (node.transitions ?? []).forEach((t, i) =>
      checkOutcome(
        t.outcome,
        [node.subflow.definitionKey],
        `nodes.${n}.transitions.${i}.outcome`,
      ),
    );
  });
  (graph.globalTransitions ?? []).forEach((g, i) => {
    if (g.on !== "SUBFLOW_ENDED") return;
    const matching = refs.filter(
      (ref) => !g.subflowKey || ref.subflowKey === g.subflowKey,
    );
    if (g.subflowKey && matching.length === 0) {
      push({
        code: "UNKNOWN_SUBFLOW_KEY",
        message: `Global "${g.key}" espera subflowKey "${g.subflowKey}", que esta definition nunca dispara.`,
        path: `globalTransitions.${i}.subflowKey`,
      });
      return;
    }
    checkOutcome(
      g.outcome,
      [...new Set(matching.map((ref) => ref.definitionKey))],
      `globalTransitions.${i}.outcome`,
    );
  });
}

export function validateWorkflowBundle(
  bundle: WorkflowBundle,
  catalogs: BundleCatalogs,
): BundleIssue[] {
  const issues: BundleIssue[] = [];
  const graphs = new Map<string, WorkflowGraph>();
  const keys = new Set<string>();
  const engineVersion = bundle.definitions[0]?.engineVersion;

  for (const def of bundle.definitions) {
    const push = (issue: Omit<BundleIssue, "definitionKey">) =>
      issues.push({ ...issue, definitionKey: def.key });
    if (keys.has(def.key)) {
      push({
        code: "DUPLICATE_KEY",
        message: `key "${def.key}" repetida no bundle.`,
      });
    }
    keys.add(def.key);
    if (def.version !== bundle.version) {
      push({
        code: "VERSION_MISMATCH",
        message: `"${def.key}" v${def.version} ≠ versão do bundle (v${bundle.version}): o bundle é versionado como conjunto.`,
      });
    }
    if (def.engineVersion !== engineVersion) {
      push({
        code: "ENGINE_VERSION_MISMATCH",
        message: `"${def.key}" usa engineVersion ${def.engineVersion} (bundle: ${engineVersion}).`,
      });
    }
    try {
      compileWorkflowDefinition(def);
    } catch (error) {
      if (!(error instanceof WorkflowDefinitionError)) throw error;
      push({
        code: "DEFINITION_INVALID",
        message:
          `${error.message} ${error.issues.map((i) => `[${i.code}] ${i.message}`).join(" ")}`.trim(),
      });
    }
    const parsed = parseWorkflowGraph(def.definition);
    if (parsed.success) graphs.set(def.key, parsed.graph);
  }

  if (!keys.has(bundle.rootKey)) {
    issues.push({
      code: "ROOT_MISSING",
      message: `Definition raiz "${bundle.rootKey}" não está no bundle.`,
    });
  }

  for (const [key, graph] of graphs) {
    const push = (issue: Omit<BundleIssue, "definitionKey">) =>
      issues.push({ ...issue, definitionKey: key });
    for (const ref of subflowRefsOf(graph)) {
      if (!keys.has(ref.definitionKey)) {
        push({
          code: "SUBFLOW_REF_MISSING",
          message: `Subfluxo "${ref.definitionKey}" não está no bundle v${bundle.version}.`,
          path: ref.path,
        });
      }
    }
    checkMetadata(graph, catalogs, push);
    checkEvents(graph, catalogs, push);
    checkSubflowEndedFilters(graph, graphs, push);
  }

  // Órfãs: definitions que nenhuma cadeia a partir da raiz dispara.
  const reached = new Set<string>([bundle.rootKey]);
  const queue = [bundle.rootKey];
  while (queue.length > 0) {
    const graph = graphs.get(queue.shift()!);
    for (const ref of graph ? subflowRefsOf(graph) : []) {
      if (!reached.has(ref.definitionKey)) {
        reached.add(ref.definitionKey);
        queue.push(ref.definitionKey);
      }
    }
  }
  for (const key of keys) {
    if (!reached.has(key)) {
      issues.push({
        code: "ORPHAN_DEFINITION",
        definitionKey: key,
        message: `"${key}" não é disparada por nenhuma definition a partir de "${bundle.rootKey}".`,
      });
    }
  }
  return issues;
}
