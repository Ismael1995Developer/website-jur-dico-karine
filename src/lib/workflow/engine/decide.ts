/**
 * Núcleo determinístico do motor de workflow — Rodada 2A.
 *
 * `decide()` é PURA: dados (definition compilada, estado, sinal, `now`) →
 * dados (DecisionResult). Não acessa banco, relógio global, aleatoriedade
 * nem executa efeito algum — só DESCREVE os efeitos que a Rodada 2B vai
 * executar. Mesmo input ⇒ mesmo output, sempre.
 *
 * Resolução de um sinal:
 *  0. status: CLOSED/CANCELED não recebem nada; PAUSED só recebe
 *     GLOBAL_ACTION (RESUME ou encerramento `allowWhenPaused`) — nem
 *     MANUAL_OVERRIDE: caso suspenso fica congelado no nó;
 *  1. START só em caso não iniciado; MANUAL_OVERRIDE vai direto ao destino;
 *  2. demais sinais: transições do nó atual (primeira que casa, na ordem
 *     declarada) e, se nenhuma, transições globais válidas no status atual;
 *  3. nada casou ⇒ WorkflowSignalNotAcceptedError (o caso não se move);
 *  4. global de lifecycle (SUSPEND/RESUME) ⇒ muda só o status, no mesmo nó;
 *  5. entrou num nó AUTO ⇒ segue a cadeia automaticamente, até
 *     MAX_AUTO_STEPS.
 */
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type {
  ContextOp,
  EffectTemplate,
  WorkflowNode,
  WorkflowTransitionDef,
} from "../definition/schema";
import type {
  JsonObject,
  LifecycleAction,
  ValueExpr,
  WorkflowCondition,
} from "../definition/types";
import { evaluateCondition, resolveValue, type FactScope } from "./conditions";
import { applyContextPatch } from "./context";
import {
  WorkflowAutoLoopError,
  WorkflowDecisionOptionError,
  WorkflowDefinitionError,
  WorkflowError,
  WorkflowInvalidNodeError,
  WorkflowSignalNotAcceptedError,
} from "./errors";
import { workflowKeys } from "./keys";
import {
  LIFECYCLE_TARGET_STATUS,
  MAX_AUTO_STEPS,
  PAUSED_ACCEPTED_SIGNALS,
  globalActiveStatuses,
} from "./rules";
import {
  workflowSignalSchema,
  type SignalSource,
  type WorkflowSignal,
} from "./signals";
import type {
  DecideInput,
  DecisionResult,
  InstanceStatus,
  RequestedEffect,
  TransitionStep,
  WorkflowState,
} from "./types";

interface Route {
  /** Em lifecycle, o próprio nó atual (o caso não sai dele). */
  to: string;
  signalType: TransitionStep["signalType"];
  transitionRef: string;
  optionKey: string | null;
  otherText: string | null;
  note: string | null;
  effects: readonly EffectTemplate[];
  context: readonly ContextOp[];
  /** Saída pela conclusão do PRÓPRIO trabalho do nó — a tarefa da TASK ou o
   * subfluxo aguardado do SUBFLOW: não pede fechar/cancelar nada. */
  completesCurrentWork: boolean;
  /** SUSPEND/RESUME: muda só o status, sem entrar em nó nenhum. */
  lifecycle: LifecycleAction | null;
}

type StepMeta = { index: number; signalKey: string; source: SignalSource };

interface Cursor {
  nodeKey: string | null;
  visit: number;
  visits: Record<string, number>;
  context: JsonObject;
  status: InstanceStatus;
  closeReason: string | null;
}

function makeRoute(
  base: Pick<Route, "to" | "signalType" | "transitionRef"> & Partial<Route>,
): Route {
  return {
    optionKey: null,
    otherText: null,
    note: null,
    effects: [],
    context: [],
    completesCurrentWork: false,
    lifecycle: null,
    ...base,
  };
}

function scopeOf(
  signal: WorkflowSignal,
  context: JsonObject,
  node: WorkflowNode | null,
  visit: number,
): FactScope {
  return {
    context,
    signal,
    node: node ? { key: node.key, type: node.type, visit } : null,
  };
}

function passes(when: WorkflowCondition | undefined, scope: FactScope) {
  return !when || evaluateCondition(when, scope);
}

function describeSignal(signal: WorkflowSignal): string {
  switch (signal.type) {
    case "JUDICIAL_EVENT":
    case "DOMAIN_EVENT":
      return `${signal.type}:${signal.eventType}`;
    case "GLOBAL_ACTION":
      return `GLOBAL_ACTION:${signal.action}`;
    case "SUBFLOW_ENDED":
      return `SUBFLOW_ENDED:${signal.subflowKey}${signal.outcome ? `:${signal.outcome}` : ""}`;
    default:
      return signal.type;
  }
}

/** Primeira transição do nó que casa com o predicado e cujo guard passa. */
function firstNodeTransition(
  node: WorkflowNode,
  scope: FactScope,
  matches: (transition: WorkflowTransitionDef) => boolean,
  signalType: Route["signalType"],
  extra: Partial<Route> = {},
): Route | null {
  const transitions = node.transitions ?? [];
  for (let index = 0; index < transitions.length; index++) {
    const transition = transitions[index];
    if (matches(transition) && passes(transition.when, scope)) {
      return makeRoute({
        to: transition.to,
        signalType,
        transitionRef: `node:${node.key}/t:${index}`,
        effects: transition.effects ?? [],
        context: transition.context ?? [],
        ...extra,
      });
    }
  }
  return null;
}

function matchLocal(
  node: WorkflowNode,
  signal: WorkflowSignal,
  visit: number,
  scope: FactScope,
): Route | null {
  switch (signal.type) {
    case "TASK_COMPLETED": {
      if (node.type !== "TASK") return null;
      const expected = workflowKeys.taskRef(node.key, visit);
      if (signal.taskRef !== expected) {
        throw new WorkflowSignalNotAcceptedError(
          "TASK_MISMATCH",
          `Tarefa "${signal.taskRef}" não é a tarefa atual de "${node.key}" (esperada "${expected}").`,
          { expected, received: signal.taskRef },
        );
      }
      return firstNodeTransition(
        node,
        scope,
        (t) => t.on === "TASK_COMPLETED",
        signal.type,
        { completesCurrentWork: true },
      );
    }
    case "DECISION_ANSWERED": {
      if (
        node.type !== "DECISION" ||
        signal.nodeKey !== node.key ||
        signal.nodeVisit !== visit
      ) {
        throw new WorkflowDecisionOptionError(
          "DECISION_NOT_CURRENT",
          `A decisão "${signal.nodeKey}" (visita ${signal.nodeVisit}) não é o passo atual do caso (atual: "${node.key}", visita ${visit}).`,
          { current: node.key, visit },
        );
      }
      const option = node.options.find((o) => o.key === signal.optionKey);
      if (!option) {
        throw new WorkflowDecisionOptionError(
          "UNKNOWN_OPTION",
          `Opção "${signal.optionKey}" não existe na decisão "${node.key}".`,
          { options: node.options.map((o) => o.key) },
        );
      }
      const otherText = signal.otherText || null; // já vem com trim do schema
      if (option.allowOther && !otherText) {
        throw new WorkflowDecisionOptionError(
          "OTHER_TEXT_REQUIRED",
          `A opção "${option.label}" exige descrever a resposta.`,
          { optionKey: option.key },
        );
      }
      return makeRoute({
        to: option.to,
        signalType: signal.type,
        transitionRef: `node:${node.key}/option:${option.key}`,
        optionKey: option.key,
        otherText: option.allowOther ? otherText : null,
        effects: option.effects ?? [],
        context: option.context ?? [],
      });
    }
    case "JUDICIAL_EVENT":
    case "DOMAIN_EVENT": {
      if (node.type !== "WAIT") return null;
      return firstNodeTransition(
        node,
        scope,
        (t) => t.on === signal.type && t.event === signal.eventType,
        signal.type,
      );
    }
    case "SUBFLOW_ENDED": {
      // Só o subfluxo desta visita do nó SUBFLOW; outro (ex.: disparado
      // em paralelo) cai para as transições globais.
      if (
        node.type !== "SUBFLOW" ||
        signal.subflowKey !== node.subflow.subflowKey ||
        signal.spawnRef !== workflowKeys.spawnRef(node.key, visit)
      ) {
        return null;
      }
      return firstNodeTransition(
        node,
        scope,
        (t) =>
          t.on === "SUBFLOW_ENDED" &&
          (!t.outcome || t.outcome === signal.outcome),
        signal.type,
        { completesCurrentWork: true },
      );
    }
    default:
      return null;
  }
}

function matchGlobal(
  definition: CompiledWorkflowDefinition,
  node: WorkflowNode,
  signal: WorkflowSignal,
  scope: FactScope,
  status: InstanceStatus,
): Route | null {
  if (node.type === "END") return null;
  for (const global of definition.graph.globalTransitions ?? []) {
    if (global.on !== signal.type) continue;
    if (!globalActiveStatuses(global).includes(status)) continue;
    if (global.from && !global.from.includes(node.key)) continue;
    if (signal.type === "GLOBAL_ACTION" && global.action !== signal.action) {
      continue;
    }
    if (
      (signal.type === "JUDICIAL_EVENT" || signal.type === "DOMAIN_EVENT") &&
      global.event !== signal.eventType
    ) {
      continue;
    }
    if (
      signal.type === "SUBFLOW_ENDED" &&
      ((global.subflowKey && global.subflowKey !== signal.subflowKey) ||
        (global.outcome && global.outcome !== signal.outcome))
    ) {
      continue;
    }
    if (!passes(global.when, scope)) continue;
    return makeRoute({
      // Sem `to` só em lifecycle (garantido pelo graph-validator).
      to: global.to ?? node.key,
      signalType: signal.type,
      transitionRef: `global:${global.key}`,
      effects: global.effects ?? [],
      context: global.context ?? [],
      lifecycle: global.lifecycle ?? null,
    });
  }
  return null;
}

function firstRoute(
  definition: CompiledWorkflowDefinition,
  state: WorkflowState,
  signal: WorkflowSignal,
): Route {
  if (signal.type === "START") {
    if (state.currentNodeKey !== null) {
      throw new WorkflowSignalNotAcceptedError(
        "ALREADY_STARTED",
        `Caso já iniciado (nó atual "${state.currentNodeKey}").`,
      );
    }
    return makeRoute({
      to: definition.graph.initialNode,
      signalType: "START",
      transitionRef: "start",
    });
  }
  if (state.currentNodeKey === null) {
    throw new WorkflowSignalNotAcceptedError(
      "NOT_STARTED",
      `Caso ainda não iniciado: só START é aceito (recebido ${signal.type}).`,
    );
  }
  const node = definition.nodes.get(state.currentNodeKey)!;

  if (signal.type === "MANUAL_OVERRIDE") {
    if (!definition.nodes.has(signal.targetNodeKey)) {
      throw new WorkflowInvalidNodeError(
        `Destino do override "${signal.targetNodeKey}" não existe na definition "${definition.key}" v${definition.version}.`,
        signal.targetNodeKey,
      );
    }
    return makeRoute({
      to: signal.targetNodeKey,
      signalType: "MANUAL_OVERRIDE",
      transitionRef: "override",
      note: signal.reason,
    });
  }

  const scope = scopeOf(signal, state.context, node, state.nodeVisit);
  const route =
    matchLocal(node, signal, state.nodeVisit, scope) ??
    matchGlobal(definition, node, signal, scope, state.status);
  if (!route && state.status === "PAUSED") {
    throw new WorkflowSignalNotAcceptedError(
      "INSTANCE_PAUSED",
      `Caso suspenso: ${describeSignal(signal)} não é permitida em PAUSED (só RESUME ou encerramento autorizado pela definition).`,
      { nodeKey: node.key, signal: describeSignal(signal) },
    );
  }
  if (!route) {
    throw new WorkflowSignalNotAcceptedError(
      "NOT_ACCEPTED",
      `"${node.key}" (${node.type}) não aceita ${describeSignal(signal)}; o caso não se move.`,
      { nodeKey: node.key, signal: describeSignal(signal) },
    );
  }
  return route;
}

/**
 * Contexto inicial de um subfluxo: SÓ os SETs declarados em `subflow.context`,
 * aplicados sobre um objeto VAZIO com a mesma infraestrutura do patch de
 * contexto (mesmos caminhos, mesmos `$fact`, cópia profunda dos valores).
 * Nada do contexto do pai passa sem estar declarado.
 */
function subflowContext(
  subflow: { context?: readonly ContextOp[] },
  scope: FactScope,
): JsonObject {
  return applyContextPatch({}, subflow.context ?? [], scope).context;
}

function resolveParams(
  params: Record<string, ValueExpr> | undefined,
  scope: FactScope,
): JsonObject {
  const resolved: JsonObject = {};
  for (const [name, value] of Object.entries(params ?? {})) {
    resolved[name] = resolveValue(value, scope);
  }
  return resolved;
}

function materialize(
  template: EffectTemplate,
  effectKey: string,
  nodeKey: string,
  nodeVisit: number,
  origin: "ON_ENTER" | "TRANSITION",
  scope: FactScope,
): RequestedEffect {
  const base = { effectKey, nodeKey, nodeVisit, origin };
  switch (template.kind) {
    case "CREATE_DEADLINE":
    case "CREATE_REMINDER":
      return {
        ...base,
        kind: template.kind,
        params: {
          ...resolveParams(template.params, scope),
          title: template.title,
        },
      };
    case "CREATE_HEARING":
      return {
        ...base,
        kind: template.kind,
        params: resolveParams(template.params, scope),
      };
    case "SET_PROCESS_STATUS":
      return {
        ...base,
        kind: template.kind,
        params: { status: template.status },
      };
    case "SPAWN_SUBFLOW":
      return {
        ...base,
        kind: template.kind,
        params: {
          spawnRef: effectKey,
          definitionKey: template.subflow.definitionKey,
          subflowKey: template.subflow.subflowKey,
          waitForEnd: false,
          context: subflowContext(template.subflow, scope),
        },
      };
  }
}

function takeStep(
  definition: CompiledWorkflowDefinition,
  signal: WorkflowSignal,
  cursor: Cursor,
  route: Route,
  meta: StepMeta,
): { cursor: Cursor; step: TransitionStep } {
  const fromNode =
    cursor.nodeKey === null ? null : definition.nodes.get(cursor.nodeKey)!;
  const target = definition.nodes.get(route.to);
  if (!target) {
    throw new WorkflowInvalidNodeError(
      `Destino "${route.to}" não existe na definition.`,
      route.to,
    );
  }
  const fromScope = scopeOf(signal, cursor.context, fromNode, cursor.visit);
  const visit = (cursor.visits[target.key] ?? 0) + 1;
  const effects: RequestedEffect[] = [];

  // 1. Saiu de uma TASK/SUBFLOW por outro caminho (global/override): a
  //    tarefa aberta daquela visita deixa de fazer sentido e o subfluxo
  //    aguardado não pode ficar órfão. Subfluxo "dispara e segue"
  //    (SPAWN_SUBFLOW declarado) nunca é cancelado aqui.
  if (fromNode?.type === "TASK" && !route.completesCurrentWork) {
    const taskRef = workflowKeys.taskRef(fromNode.key, cursor.visit);
    effects.push({
      effectKey: workflowKeys.completeTask(taskRef),
      nodeKey: fromNode.key,
      nodeVisit: cursor.visit,
      origin: "ENGINE",
      kind: "COMPLETE_TASK",
      params: { taskRef, resolution: "SUPERSEDED" },
    });
  }
  if (fromNode?.type === "SUBFLOW" && !route.completesCurrentWork) {
    const spawnRef = workflowKeys.spawnRef(fromNode.key, cursor.visit);
    effects.push({
      effectKey: workflowKeys.cancelSubflow(spawnRef),
      nodeKey: fromNode.key,
      nodeVisit: cursor.visit,
      origin: "ENGINE",
      kind: "CANCEL_SUBFLOW",
      params: {
        spawnRef,
        subflowKey: fromNode.subflow.subflowKey,
        resolution: "SUPERSEDED",
      },
    });
  }

  // 2. Efeitos e patch declarados na transição (escopo = antes do passo,
  //    o mesmo do guard).
  for (const template of route.effects) {
    effects.push(
      materialize(
        template,
        workflowKeys.transitionEffect(meta.signalKey, template.key),
        target.key,
        visit,
        "TRANSITION",
        fromScope,
      ),
    );
  }
  const patch = applyContextPatch(cursor.context, route.context, fromScope);

  // 3. Entrada no nó: efeitos do tipo do nó + onEnter (escopo = nó novo,
  //    contexto já com o patch).
  const toScope = scopeOf(signal, patch.context, target, visit);
  if (target.type === "TASK") {
    const taskRef = workflowKeys.taskRef(target.key, visit);
    effects.push({
      effectKey: taskRef,
      nodeKey: target.key,
      nodeVisit: visit,
      origin: "ENGINE",
      kind: "CREATE_TASK",
      params: {
        taskRef,
        title: target.task.title,
        actionType: target.task.actionType ?? null,
        checklist: (target.task.checklist ?? []).map((item) => ({
          title: item.title,
          // Mesmo default de LegalActionChecklistItem.required.
          required: item.required ?? true,
        })),
      },
    });
  }
  if (target.type === "SUBFLOW") {
    const spawnRef = workflowKeys.spawnRef(target.key, visit);
    effects.push({
      effectKey: spawnRef,
      nodeKey: target.key,
      nodeVisit: visit,
      origin: "ENGINE",
      kind: "SPAWN_SUBFLOW",
      params: {
        spawnRef,
        definitionKey: target.subflow.definitionKey,
        subflowKey: target.subflow.subflowKey,
        waitForEnd: true,
        // Escopo de ENTRADA no nó (contexto do pai já com o patch da
        // transição) — o mesmo dos efeitos `onEnter`.
        context: subflowContext(target.subflow, toScope),
      },
    });
  }
  for (const template of target.onEnter ?? []) {
    effects.push(
      materialize(
        template,
        workflowKeys.enterEffect(target.key, visit, template.key),
        target.key,
        visit,
        "ON_ENTER",
        toScope,
      ),
    );
  }

  const isEnd = target.type === "END";
  return {
    cursor: {
      nodeKey: target.key,
      visit,
      visits: { ...cursor.visits, [target.key]: visit },
      context: patch.context,
      status: isEnd ? "CLOSED" : cursor.status,
      closeReason: isEnd ? (target.closeReason ?? null) : cursor.closeReason,
    },
    step: {
      index: meta.index,
      signalType: route.signalType,
      signalKey: meta.signalKey,
      source: meta.source,
      actorId: signal.actorId ?? null,
      fromNodeKey: cursor.nodeKey,
      toNodeKey: target.key,
      toNodeVisit: visit,
      transitionRef: route.transitionRef,
      optionKey: route.optionKey,
      otherText: route.otherText,
      note: route.note,
      lifecycle: null,
      contextPatch: patch.applied,
      effects,
    },
  };
}

/**
 * SUSPEND/RESUME: muda só o status. Nó, boardColumn, visita e `visits` ficam
 * como estão; nenhuma tarefa é fechada e nenhum subfluxo cancelado (o caso
 * não saiu do nó). Patch/efeitos só se a transição global declarar.
 */
function changeLifecycle(
  definition: CompiledWorkflowDefinition,
  signal: WorkflowSignal,
  cursor: Cursor,
  route: Route,
  action: LifecycleAction,
  meta: StepMeta,
): { cursor: Cursor; step: TransitionStep } {
  const node = definition.nodes.get(cursor.nodeKey!)!;
  const scope = scopeOf(signal, cursor.context, node, cursor.visit);
  const effects = route.effects.map((template) =>
    materialize(
      template,
      workflowKeys.transitionEffect(meta.signalKey, template.key),
      node.key,
      cursor.visit,
      "TRANSITION",
      scope,
    ),
  );
  const patch = applyContextPatch(cursor.context, route.context, scope);
  return {
    cursor: {
      ...cursor,
      context: patch.context,
      status: LIFECYCLE_TARGET_STATUS[action],
    },
    step: {
      index: meta.index,
      signalType: route.signalType,
      signalKey: meta.signalKey,
      source: meta.source,
      actorId: signal.actorId ?? null,
      fromNodeKey: node.key,
      toNodeKey: node.key,
      toNodeVisit: cursor.visit,
      transitionRef: route.transitionRef,
      optionKey: null,
      otherText: null,
      note: null,
      lifecycle: action,
      contextPatch: patch.applied,
      effects,
    },
  };
}

function assertState(
  definition: CompiledWorkflowDefinition,
  state: WorkflowState,
) {
  const { context } = state;
  if (
    typeof context !== "object" ||
    context === null ||
    Array.isArray(context)
  ) {
    throw new WorkflowError(
      "Contexto do caso precisa ser um objeto JSON.",
      "INVALID_STATE",
      400,
    );
  }
  if (state.currentNodeKey === null) return;
  if (!definition.nodes.has(state.currentNodeKey)) {
    throw new WorkflowInvalidNodeError(
      `Nó atual "${state.currentNodeKey}" não existe na definition "${definition.key}" v${definition.version}.`,
      state.currentNodeKey,
      "STATE_NODE_UNKNOWN",
    );
  }
  if (!Number.isInteger(state.nodeVisit) || state.nodeVisit < 1) {
    throw new WorkflowError(
      "nodeVisit precisa ser inteiro ≥ 1 num caso iniciado.",
      "INVALID_STATE",
      400,
    );
  }
}

export function decide(input: DecideInput): DecisionResult {
  const { definition, state, now } = input;
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new WorkflowError(
      "`now` precisa ser uma data válida (relógio injetado).",
      "INVALID_INPUT",
      400,
    );
  }
  const parsed = workflowSignalSchema.safeParse(input.signal);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new WorkflowSignalNotAcceptedError(
      "INVALID_SIGNAL",
      `Sinal inválido: ${issues.map((i) => `${i.path || "(raiz)"}: ${i.message}`).join("; ")}`,
      { issues },
    );
  }
  const signal = parsed.data;
  assertState(definition, state);
  if (state.status !== "ACTIVE" && state.status !== "PAUSED") {
    throw new WorkflowSignalNotAcceptedError(
      "INSTANCE_NOT_ACTIVE",
      `Caso com status ${state.status} não recebe sinais.`,
    );
  }
  if (state.status === "PAUSED" && !PAUSED_ACCEPTED_SIGNALS.has(signal.type)) {
    throw new WorkflowSignalNotAcceptedError(
      "INSTANCE_PAUSED",
      `Caso suspenso (PAUSED) não se move com ${describeSignal(signal)}: retome (RESUME) antes.`,
      { nodeKey: state.currentNodeKey, signal: describeSignal(signal) },
    );
  }

  const steps: TransitionStep[] = [];
  let cursor: Cursor = {
    nodeKey: state.currentNodeKey,
    visit: state.nodeVisit,
    visits: { ...state.visits },
    context: state.context,
    status: state.status,
    closeReason: null,
  };

  const route = firstRoute(definition, state, signal);
  const meta: StepMeta = {
    index: 0,
    signalKey: signal.signalKey,
    source: signal.source,
  };
  let taken = route.lifecycle
    ? changeLifecycle(definition, signal, cursor, route, route.lifecycle, meta)
    : takeStep(definition, signal, cursor, route, meta);
  cursor = taken.cursor;
  steps.push(taken.step);

  let node = definition.nodes.get(cursor.nodeKey!)!;
  let autoSteps = 0;
  while (node.type === "AUTO") {
    autoSteps += 1;
    if (autoSteps > MAX_AUTO_STEPS) {
      throw new WorkflowAutoLoopError(
        `Mais de ${MAX_AUTO_STEPS} passos AUTO seguidos numa única decisão (a partir de "${steps[0].toNodeKey}").`,
        { path: steps.map((s) => s.toNodeKey) },
      );
    }
    const autoRoute = firstNodeTransition(
      node,
      scopeOf(signal, cursor.context, node, cursor.visit),
      (t) => t.on === "AUTO",
      "AUTO",
    );
    if (!autoRoute) {
      // Inalcançável numa definition validada (AUTO exige saída
      // incondicional), mas nunca deixa o caso "no ar".
      throw new WorkflowDefinitionError(
        `AUTO "${node.key}" sem saída válida para o contexto atual.`,
        [],
        "AUTO_NO_ROUTE",
      );
    }
    taken = takeStep(definition, signal, cursor, autoRoute, {
      index: steps.length,
      signalKey: workflowKeys.autoStep(signal.signalKey, autoSteps),
      source: "SYSTEM",
    });
    cursor = taken.cursor;
    steps.push(taken.step);
    node = definition.nodes.get(cursor.nodeKey!)!;
  }

  return {
    accepted: true,
    signalType: signal.type,
    signalKey: signal.signalKey,
    fromNodeKey: state.currentNodeKey,
    toNodeKey: node.key,
    boardColumn: node.boardColumn,
    status: cursor.status,
    closeReason: cursor.closeReason,
    nodeVisit: cursor.visit,
    visits: cursor.visits,
    nodeEnteredAt: route.lifecycle ? null : now.toISOString(),
    lockVersion: state.lockVersion + 1,
    context: cursor.context,
    contextPatch: steps.flatMap((step) => step.contextPatch),
    steps,
    effects: steps.flatMap((step) => step.effects),
  };
}
