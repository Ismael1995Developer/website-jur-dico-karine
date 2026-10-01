/**
 * Validação estrutural de uma WorkflowDefinition antes de publicar (e ao
 * compilar). Função pura: recebe o grafo já no formato do schema e devolve a
 * lista de problemas — vazia = válido.
 *
 * Ciclos NÃO são inválidos por si: revisão → elaboração, recurso repetível e
 * perícia/esclarecimentos são laços legítimos que esperam intervenção humana
 * ou evento. O que é rejeitado é o ciclo feito SÓ de nós AUTO (giraria sem
 * nunca esperar ninguém) e a cadeia AUTO acíclica maior que MAX_AUTO_STEPS —
 * o mesmo limite que o motor aplica em runtime, como defesa extra.
 */
import { MAX_AUTO_STEPS, globalActiveStatuses } from "../engine/rules";
import type {
  EffectTemplate,
  GlobalTransitionDef,
  WorkflowGraph,
  WorkflowNode,
  WorkflowTransitionDef,
} from "./schema";
import type {
  NodeType,
  TransitionTrigger,
  WorkflowGraphIssue,
  WorkflowGraphIssueCode,
} from "./types";

/** Gatilhos aceitos por tipo de nó. DECISION roteia por `options`; END é
 * terminal. */
const NODE_TRIGGERS: Record<NodeType, readonly TransitionTrigger[]> = {
  TASK: ["TASK_COMPLETED"],
  WAIT: ["JUDICIAL_EVENT", "DOMAIN_EVENT"],
  SUBFLOW: ["SUBFLOW_ENDED"],
  AUTO: ["AUTO"],
  DECISION: [],
  END: [],
};

/** Nós que não podem ficar presos: a lista precisa terminar numa transição
 * incondicional (sem `when`/filtros). WAIT fica de fora de propósito — um
 * evento que não interessa simplesmente não é aceito e o caso segue
 * esperando. */
const NEEDS_FALLBACK: ReadonlySet<NodeType> = new Set([
  "TASK",
  "SUBFLOW",
  "AUTO",
]);

const EVENT_TRIGGERS: ReadonlySet<string> = new Set([
  "JUDICIAL_EVENT",
  "DOMAIN_EVENT",
]);

type Issues = WorkflowGraphIssue[];

function push(
  issues: Issues,
  code: WorkflowGraphIssueCode,
  message: string,
  extra: { nodeKey?: string; path?: string } = {},
) {
  issues.push({ code, message, ...extra });
}

function isCatchAll(transition: WorkflowTransitionDef): boolean {
  return !transition.when && !transition.event && !transition.outcome;
}

/** `earlier` captura tudo o que `later` capturaria → `later` nunca dispara. */
function coversNodeTransition(
  earlier: WorkflowTransitionDef,
  later: WorkflowTransitionDef,
): boolean {
  return (
    earlier.on === later.on &&
    !earlier.when &&
    (earlier.event === undefined || earlier.event === later.event) &&
    (earlier.outcome === undefined || earlier.outcome === later.outcome)
  );
}

function coversGlobalTransition(
  earlier: GlobalTransitionDef,
  later: GlobalTransitionDef,
): boolean {
  const same = <T>(a: T | undefined, b: T | undefined) =>
    a === undefined || a === b;
  const fromCovers =
    earlier.from === undefined ||
    (later.from !== undefined &&
      later.from.every((key) => earlier.from!.includes(key)));
  const earlierStatuses = globalActiveStatuses(earlier);
  const statusCovers = globalActiveStatuses(later).every((status) =>
    earlierStatuses.includes(status),
  );
  return (
    earlier.on === later.on &&
    !earlier.when &&
    same(earlier.action, later.action) &&
    same(earlier.event, later.event) &&
    same(earlier.subflowKey, later.subflowKey) &&
    same(earlier.outcome, later.outcome) &&
    fromCovers &&
    statusCovers
  );
}

function checkEffectKeys(
  issues: Issues,
  effects: readonly EffectTemplate[] | undefined,
  path: string,
  nodeKey?: string,
) {
  const seen = new Set<string>();
  (effects ?? []).forEach((effect, index) => {
    if (seen.has(effect.key)) {
      push(
        issues,
        "DUPLICATE_EFFECT_KEY",
        `Chave de efeito "${effect.key}" repetida na mesma lista.`,
        { nodeKey, path: `${path}.${index}.key` },
      );
    }
    seen.add(effect.key);
  });
}

function checkNodeTransitions(
  issues: Issues,
  node: WorkflowNode,
  path: string,
  nodeKeys: ReadonlySet<string>,
) {
  const transitions = node.transitions ?? [];
  const allowed = NODE_TRIGGERS[node.type];

  if (node.type === "END" && transitions.length > 0) {
    push(
      issues,
      "END_HAS_TRANSITIONS",
      `END "${node.key}" é terminal e não pode ter saídas.`,
      { nodeKey: node.key, path: `${path}.transitions` },
    );
    return;
  }
  if (node.type === "DECISION" && transitions.length > 0) {
    push(
      issues,
      "DECISION_HAS_TRANSITIONS",
      `DECISION "${node.key}" roteia só por "options", não por "transitions".`,
      { nodeKey: node.key, path: `${path}.transitions` },
    );
    return;
  }
  if (allowed.length > 0 && transitions.length === 0) {
    push(
      issues,
      "NODE_WITHOUT_EXIT",
      `${node.type} "${node.key}" não tem nenhuma transição de saída.`,
      { nodeKey: node.key, path: `${path}.transitions` },
    );
    return;
  }

  transitions.forEach((transition, index) => {
    const tPath = `${path}.transitions.${index}`;
    if (!allowed.includes(transition.on)) {
      push(
        issues,
        "TRANSITION_TRIGGER_NOT_ALLOWED",
        `${node.type} "${node.key}" não aceita transição "${transition.on}" (aceita: ${allowed.join(", ")}).`,
        { nodeKey: node.key, path: `${tPath}.on` },
      );
    }
    const isEvent = EVENT_TRIGGERS.has(transition.on);
    if (isEvent && !transition.event) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        `Transição ${transition.on} precisa de "event".`,
        { nodeKey: node.key, path: `${tPath}.event` },
      );
    }
    if (!isEvent && transition.event) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        `"event" só vale em JUDICIAL_EVENT/DOMAIN_EVENT.`,
        { nodeKey: node.key, path: `${tPath}.event` },
      );
    }
    if (transition.outcome && transition.on !== "SUBFLOW_ENDED") {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        `"outcome" só vale em SUBFLOW_ENDED.`,
        { nodeKey: node.key, path: `${tPath}.outcome` },
      );
    }
    if (!nodeKeys.has(transition.to)) {
      push(issues, "UNKNOWN_TARGET", `Destino "${transition.to}" não existe.`, {
        nodeKey: node.key,
        path: `${tPath}.to`,
      });
    }
    checkEffectKeys(issues, transition.effects, `${tPath}.effects`, node.key);

    for (let earlier = 0; earlier < index; earlier++) {
      if (coversNodeTransition(transitions[earlier], transition)) {
        push(
          issues,
          "SHADOWED_TRANSITION",
          `Transição ${index} de "${node.key}" nunca dispara: a transição ${earlier} (incondicional) já captura o mesmo sinal.`,
          { nodeKey: node.key, path: tPath },
        );
        break;
      }
    }
  });

  if (NEEDS_FALLBACK.has(node.type)) {
    const last = transitions[transitions.length - 1];
    if (!isCatchAll(last)) {
      push(
        issues,
        "MISSING_FALLBACK",
        `${node.type} "${node.key}" pode ficar sem saída: a última transição precisa ser incondicional (sem "when"/filtros).`,
        {
          nodeKey: node.key,
          path: `${path}.transitions.${transitions.length - 1}`,
        },
      );
    }
  }
}

function checkGlobals(
  issues: Issues,
  graph: WorkflowGraph,
  nodesByKey: ReadonlyMap<string, WorkflowNode>,
) {
  const globals = graph.globalTransitions ?? [];
  const seen = new Set<string>();
  globals.forEach((global, index) => {
    const path = `globalTransitions.${index}`;
    if (seen.has(global.key)) {
      push(
        issues,
        "DUPLICATE_GLOBAL_KEY",
        `Transição global "${global.key}" repetida.`,
        { path: `${path}.key` },
      );
    }
    seen.add(global.key);

    const isAction = global.on === "GLOBAL_ACTION";
    const isEvent = EVENT_TRIGGERS.has(global.on);
    const isSubflow = global.on === "SUBFLOW_ENDED";
    if (isAction !== Boolean(global.action)) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        isAction
          ? `GLOBAL_ACTION precisa de "action".`
          : `"action" só vale em GLOBAL_ACTION.`,
        { path: `${path}.action` },
      );
    }
    if (isEvent !== Boolean(global.event)) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        isEvent
          ? `${global.on} precisa de "event".`
          : `"event" só vale em JUDICIAL_EVENT/DOMAIN_EVENT.`,
        { path: `${path}.event` },
      );
    }
    if (!isSubflow && (global.subflowKey || global.outcome)) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        `"subflowKey"/"outcome" só valem em SUBFLOW_ENDED.`,
        { path },
      );
    }
    if (!global.lifecycle && !global.to) {
      push(
        issues,
        "TRANSITION_FIELD_NOT_ALLOWED",
        `Transição global "${global.key}" precisa de "to" (ou de "lifecycle").`,
        { path: `${path}.to` },
      );
    }
    if (global.to && !nodesByKey.has(global.to)) {
      push(
        issues,
        "UNKNOWN_TARGET",
        `Destino "${global.to}" da transição global "${global.key}" não existe.`,
        { path: `${path}.to` },
      );
    }
    checkGlobalLifecycleFields(issues, global, path, nodesByKey);
    (global.from ?? []).forEach((from, fromIndex) => {
      const origin = nodesByKey.get(from);
      if (!origin) {
        push(
          issues,
          "UNKNOWN_FROM_NODE",
          `Origem "${from}" da transição global "${global.key}" não existe.`,
          { path: `${path}.from.${fromIndex}` },
        );
      } else if (origin.type === "END") {
        push(
          issues,
          "GLOBAL_FROM_END",
          `END "${from}" é terminal: não pode ser origem de transição global.`,
          { path: `${path}.from.${fromIndex}` },
        );
      }
    });
    checkEffectKeys(issues, global.effects, `${path}.effects`);

    for (let earlier = 0; earlier < index; earlier++) {
      if (coversGlobalTransition(globals[earlier], global)) {
        push(
          issues,
          "SHADOWED_TRANSITION",
          `Transição global "${global.key}" nunca dispara: "${globals[earlier].key}" (incondicional) já captura o mesmo sinal.`,
          { path },
        );
        break;
      }
    }
  });
  checkLifecycleCoherence(issues, globals);
}

/**
 * Campos de lifecycle de UMA transição global. Com o caso PAUSED só se
 * retoma (RESUME) ou se encerra (global `allowWhenPaused` → END); sinal de
 * evento nunca movimenta caso suspenso.
 */
function checkGlobalLifecycleFields(
  issues: Issues,
  global: GlobalTransitionDef,
  path: string,
  nodesByKey: ReadonlyMap<string, WorkflowNode>,
) {
  const isAction = global.on === "GLOBAL_ACTION";
  if (global.lifecycle) {
    if (!isAction) {
      push(
        issues,
        "INVALID_LIFECYCLE",
        `"lifecycle" só vale em GLOBAL_ACTION (recebido ${global.on}).`,
        { path: `${path}.lifecycle` },
      );
    }
    if (global.to) {
      push(
        issues,
        "INVALID_LIFECYCLE",
        `${global.lifecycle} muda só o status: o caso fica no nó atual — não declare "to".`,
        { path: `${path}.to` },
      );
    }
  }
  if (!global.allowWhenPaused) return;
  if (!isAction) {
    push(
      issues,
      "INVALID_LIFECYCLE",
      `"allowWhenPaused" só vale em GLOBAL_ACTION: ${global.on} nunca movimenta caso suspenso.`,
      { path: `${path}.allowWhenPaused` },
    );
  } else if (global.lifecycle) {
    push(
      issues,
      "INVALID_LIFECYCLE",
      `"allowWhenPaused" não combina com "lifecycle" (RESUME já vale só com o caso suspenso; SUSPEND nunca vale nele).`,
      { path: `${path}.allowWhenPaused` },
    );
  } else {
    const target = global.to ? nodesByKey.get(global.to) : undefined;
    if (target && target.type !== "END") {
      push(
        issues,
        "INVALID_LIFECYCLE",
        `Com o caso suspenso só se encerra: "allowWhenPaused" exige destino END ("${target.key}" é ${target.type}).`,
        { path: `${path}.to` },
      );
    }
  }
}

/** Quem pode suspender precisa sempre poder retomar; RESUME e
 * `allowWhenPaused` sem nenhum SUSPEND nunca disparam. */
function checkLifecycleCoherence(
  issues: Issues,
  globals: readonly GlobalTransitionDef[],
) {
  const canSuspend = globals.some((g) => g.lifecycle === "SUSPEND");
  if (!canSuspend) {
    globals.forEach((global, index) => {
      if (global.lifecycle === "RESUME" || global.allowWhenPaused) {
        push(
          issues,
          "INVALID_LIFECYCLE",
          `"${global.key}" só vale com o caso suspenso, mas nenhuma transição global SUSPEND existe.`,
          { path: `globalTransitions.${index}` },
        );
      }
    });
    return;
  }
  // Sem `from` e sem `when`: um caso suspenso pode estar em qualquer nó
  // onde algum SUSPEND vale e nunca pode ficar preso.
  const alwaysResumable = globals.some(
    (g) => g.lifecycle === "RESUME" && !g.from && !g.when,
  );
  if (!alwaysResumable) {
    push(
      issues,
      "SUSPEND_WITHOUT_RESUME",
      `Há SUSPEND, mas nenhum RESUME incondicional (sem "from"/"when"): um caso suspenso poderia nunca ser retomado.`,
      { path: "globalTransitions" },
    );
  }
}

function outgoingTargets(node: WorkflowNode, graph: WorkflowGraph): string[] {
  const targets = (node.transitions ?? []).map((t) => t.to);
  if (node.type === "DECISION") {
    targets.push(...node.options.map((option) => option.to));
  }
  if (node.type !== "END") {
    for (const global of graph.globalTransitions ?? []) {
      // Sem `to` = lifecycle: não sai do nó.
      if (global.to && (!global.from || global.from.includes(node.key))) {
        targets.push(global.to);
      }
    }
  }
  return targets;
}

function checkReachability(
  issues: Issues,
  graph: WorkflowGraph,
  nodesByKey: ReadonlyMap<string, WorkflowNode>,
) {
  const reached = new Set<string>([graph.initialNode]);
  const queue = [graph.initialNode];
  while (queue.length > 0) {
    const node = nodesByKey.get(queue.shift()!);
    if (!node) continue;
    for (const target of outgoingTargets(node, graph)) {
      if (nodesByKey.has(target) && !reached.has(target)) {
        reached.add(target);
        queue.push(target);
      }
    }
  }

  graph.nodes.forEach((node, index) => {
    if (!reached.has(node.key)) {
      push(
        issues,
        "UNREACHABLE_NODE",
        `Nó "${node.key}" não é alcançável a partir de "${graph.initialNode}".`,
        { nodeKey: node.key, path: `nodes.${index}` },
      );
    }
  });
  const endReached = graph.nodes.some(
    (node) => node.type === "END" && reached.has(node.key),
  );
  if (!endReached) {
    push(
      issues,
      "NO_REACHABLE_END",
      `Nenhum END é alcançável a partir de "${graph.initialNode}".`,
    );
  }
}

/** Nó AUTO → nós AUTO que ele alcança direto (a cadeia que o motor segue
 * sem esperar ninguém). Qualquer outro tipo de nó interrompe a cadeia. */
function autoEdgesOf(
  nodesByKey: ReadonlyMap<string, WorkflowNode>,
): Map<string, string[]> {
  const autoEdges = new Map<string, string[]>();
  for (const node of nodesByKey.values()) {
    if (node.type !== "AUTO") continue;
    autoEdges.set(
      node.key,
      (node.transitions ?? [])
        .map((t) => t.to)
        .filter((to) => nodesByKey.get(to)?.type === "AUTO"),
    );
  }
  return autoEdges;
}

/** Ciclos formados só por nós AUTO ligados por transições AUTO. Devolve se
 * achou algum. */
function checkAutoCycles(
  issues: Issues,
  autoEdges: ReadonlyMap<string, readonly string[]>,
): boolean {
  // DFS iterativo com cores (0 = novo, 1 = na pilha, 2 = concluído).
  const color = new Map<string, number>();
  const reported = new Set<string>();
  for (const start of autoEdges.keys()) {
    if (color.get(start)) continue;
    const stack: { key: string; next: number }[] = [{ key: start, next: 0 }];
    const path: string[] = [start];
    color.set(start, 1);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const edges = autoEdges.get(frame.key) ?? [];
      if (frame.next >= edges.length) {
        color.set(frame.key, 2);
        stack.pop();
        path.pop();
        continue;
      }
      const target = edges[frame.next++];
      const state = color.get(target) ?? 0;
      if (state === 1) {
        const cycle = path.slice(path.indexOf(target));
        const id = [...cycle].sort().join(">");
        if (!reported.has(id)) {
          reported.add(id);
          push(
            issues,
            "AUTO_CYCLE",
            `Ciclo só de nós AUTO (nunca espera intervenção): ${[...cycle, target].join(" → ")}.`,
            { nodeKey: target },
          );
        }
      } else if (state === 0) {
        color.set(target, 1);
        stack.push({ key: target, next: 0 });
        path.push(target);
      }
    }
  }
  return reported.size > 0;
}

/**
 * Cadeia AUTO acíclica mais longa: `decide()` segue no máximo MAX_AUTO_STEPS
 * nós AUTO por chamada, então uma cadeia maior seria definition "válida" que
 * só falha em runtime. Profundidade de um nó AUTO = ele + a maior cadeia
 * AUTO depois dele (pior caso entre os guards). Só roda sem ciclo AUTO
 * (grafo acíclico ⇒ recursão termina). Reporta cada início de cadeia longa
 * (nó AUTO sem antecessor AUTO) — os nós do meio já estão contidos nele.
 */
function checkAutoChains(
  issues: Issues,
  autoEdges: ReadonlyMap<string, readonly string[]>,
) {
  const depth = new Map<string, number>();
  const depthOf = (key: string): number => {
    let value = depth.get(key);
    if (value === undefined) {
      value = 1 + Math.max(0, ...(autoEdges.get(key) ?? []).map(depthOf));
      depth.set(key, value);
    }
    return value;
  };
  const hasAutoParent = new Set([...autoEdges.values()].flat());
  for (const key of autoEdges.keys()) {
    const length = depthOf(key);
    if (length > MAX_AUTO_STEPS && !hasAutoParent.has(key)) {
      push(
        issues,
        "AUTO_CHAIN_TOO_LONG",
        `Até ${length} nós AUTO seguidos a partir de "${key}" (limite ${MAX_AUTO_STEPS} por decisão): intercale um nó que espere interação.`,
        { nodeKey: key },
      );
    }
  }
}

export function validateWorkflowGraph(
  graph: WorkflowGraph,
): WorkflowGraphIssue[] {
  const issues: Issues = [];
  const nodesByKey = new Map<string, WorkflowNode>();

  graph.nodes.forEach((node, index) => {
    if (nodesByKey.has(node.key)) {
      push(
        issues,
        "DUPLICATE_NODE_KEY",
        `Chave de nó "${node.key}" repetida.`,
        { nodeKey: node.key, path: `nodes.${index}.key` },
      );
    } else {
      nodesByKey.set(node.key, node);
    }
  });
  if (!nodesByKey.has(graph.initialNode)) {
    push(
      issues,
      "INITIAL_NODE_MISSING",
      `Nó inicial "${graph.initialNode}" não existe.`,
      { path: "initialNode" },
    );
  }

  const nodeKeys = new Set(nodesByKey.keys());
  graph.nodes.forEach((node, index) => {
    const path = `nodes.${index}`;
    checkNodeTransitions(issues, node, path, nodeKeys);
    checkEffectKeys(issues, node.onEnter, `${path}.onEnter`, node.key);
    if (node.type === "DECISION") {
      const optionKeys = new Set<string>();
      node.options.forEach((option, optionIndex) => {
        const oPath = `${path}.options.${optionIndex}`;
        if (optionKeys.has(option.key)) {
          push(
            issues,
            "DUPLICATE_OPTION_KEY",
            `Opção "${option.key}" repetida em "${node.key}".`,
            { nodeKey: node.key, path: `${oPath}.key` },
          );
        }
        optionKeys.add(option.key);
        if (!nodeKeys.has(option.to)) {
          push(
            issues,
            "UNKNOWN_TARGET",
            `Destino "${option.to}" da opção "${option.key}" não existe.`,
            { nodeKey: node.key, path: `${oPath}.to` },
          );
        }
        checkEffectKeys(issues, option.effects, `${oPath}.effects`, node.key);
      });
    }
  });

  checkGlobals(issues, graph, nodesByKey);
  if (nodesByKey.has(graph.initialNode)) {
    checkReachability(issues, graph, nodesByKey);
  }
  const autoEdges = autoEdgesOf(nodesByKey);
  if (!checkAutoCycles(issues, autoEdges)) {
    checkAutoChains(issues, autoEdges);
  }
  return issues;
}
