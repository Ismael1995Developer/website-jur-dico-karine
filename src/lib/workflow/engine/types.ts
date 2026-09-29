/**
 * Tipos de entrada/saída de `decide()` — DTOs de domínio, independentes do
 * Prisma. A Rodada 2B mapeia WorkflowInstance ⇄ WorkflowState e persiste
 * DecisionResult (steps → WorkflowTransition; effects → WorkflowEffect).
 */
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type { JsonObject, LifecycleAction } from "../definition/types";
import type { AppliedContextOp } from "./context";
import type { SignalSource, SignalType, WorkflowSignalInput } from "./signals";

/** Mesmo vocabulário de WorkflowInstance.status. */
export const INSTANCE_STATUSES = [
  "ACTIVE",
  "PAUSED",
  "CLOSED",
  "CANCELED",
] as const;
export type InstanceStatus = (typeof INSTANCE_STATUSES)[number];

export interface WorkflowState {
  /** Informativo (as chaves do motor não dependem dele). */
  instanceId?: number | null;
  status: InstanceStatus;
  /** `null` = caso ainda não iniciado (só START é aceito). */
  currentNodeKey: string | null;
  boardColumn: string | null;
  /** Visita do nó atual (0 antes do START). */
  nodeVisit: number;
  /**
   * Quantas vezes cada nó já foi ENTRADO neste caso. Necessário para laços
   * (revisão → elaboração → revisão): a próxima visita de um nó é
   * `visits[nó] + 1`. WorkflowInstance só guarda o `nodeVisit` do nó atual;
   * a 2B deriva este mapa do histórico (WorkflowTransition por toNodeKey).
   */
  visits: Readonly<Record<string, number>>;
  context: JsonObject;
  lockVersion: number;
}

export type EffectKind =
  | "CREATE_TASK"
  | "COMPLETE_TASK"
  | "SPAWN_SUBFLOW"
  | "CANCEL_SUBFLOW"
  | "CREATE_DEADLINE"
  | "CREATE_HEARING"
  | "CREATE_REMINDER"
  | "SET_PROCESS_STATUS";

interface EffectBase {
  /** Idempotência (UNIQUE [instanceId, effectKey] em WorkflowEffect). */
  effectKey: string;
  /** Nó/visita a que o efeito se refere. */
  nodeKey: string;
  nodeVisit: number;
  /** ENGINE = derivado do tipo do nó; ON_ENTER/TRANSITION = declarado. */
  origin: "ENGINE" | "ON_ENTER" | "TRANSITION";
}

/**
 * Pedido de efeito — só DESCRIÇÃO (dados JSON). O motor nunca executa nada;
 * a Rodada 2B executa cada pedido dentro da transação e registra no ledger.
 */
export type RequestedEffect =
  | (EffectBase & {
      kind: "CREATE_TASK";
      params: {
        taskRef: string;
        title: string;
        actionType: string | null;
        checklist: { title: string; required: boolean }[];
      };
    })
  | (EffectBase & {
      kind: "COMPLETE_TASK";
      /** Tarefa do nó abandonado por outro caminho (global/override). */
      params: { taskRef: string; resolution: "SUPERSEDED" };
    })
  | (EffectBase & {
      kind: "SPAWN_SUBFLOW";
      params: {
        spawnRef: string;
        definitionKey: string;
        subflowKey: string;
        /** true = nó SUBFLOW (o pai espera SUBFLOW_ENDED); false = dispara e segue. */
        waitForEnd: boolean;
        /** Contexto inicial do filho, já resolvido (`{}` se a definition não
         * declarar `subflow.context`). Objeto novo — nunca uma referência ao
         * contexto do pai ou ao sinal. */
        context: JsonObject;
      };
    })
  | (EffectBase & {
      kind: "CANCEL_SUBFLOW";
      /**
       * Subfluxo AGUARDADO (nó SUBFLOW) que o pai abandonou por outro caminho
       * (global/override) — nunca o encerrado pelo próprio SUBFLOW_ENDED, nem
       * um "dispara e segue". `spawnRef` = o do SPAWN_SUBFLOW daquela visita.
       */
      params: {
        spawnRef: string;
        subflowKey: string;
        resolution: "SUPERSEDED";
      };
    })
  | (EffectBase & {
      kind:
        | "CREATE_DEADLINE"
        | "CREATE_HEARING"
        | "CREATE_REMINDER"
        | "SET_PROCESS_STATUS";
      params: JsonObject;
    });

/** Um passo = uma futura linha de WorkflowTransition. */
export interface TransitionStep {
  index: number;
  /** Tipo do sinal; "AUTO" nos passos automáticos da cadeia. */
  signalType: SignalType | "AUTO";
  signalKey: string;
  source: SignalSource;
  actorId: number | null;
  fromNodeKey: string | null;
  toNodeKey: string;
  toNodeVisit: number;
  /** Qual regra da definition foi usada (ex.: `node:TRIAGEM/t:0`). */
  transitionRef: string;
  optionKey: string | null;
  otherText: string | null;
  /** Motivo do MANUAL_OVERRIDE. */
  note: string | null;
  /**
   * SUSPEND/RESUME: passo que só muda o status — NÃO é entrada no nó
   * (from = to = nó atual, toNodeVisit = visita atual). Quem derivar
   * `visits` do histórico precisa ignorá-lo. `null` nos demais passos.
   */
  lifecycle: LifecycleAction | null;
  contextPatch: AppliedContextOp[];
  effects: RequestedEffect[];
}

export interface DecisionResult {
  accepted: true;
  signalType: SignalType;
  signalKey: string;
  fromNodeKey: string | null;
  /** Nó final, depois de toda a cadeia AUTO. */
  toNodeKey: string;
  boardColumn: string;
  status: InstanceStatus;
  closeReason: string | null;
  nodeVisit: number;
  visits: Record<string, number>;
  /** `now` recebido (ISO) — vira nodeEnteredAt. `null` = o caso não mudou
   * de nó (SUSPEND/RESUME): manter o nodeEnteredAt atual. */
  nodeEnteredAt: string | null;
  /** state.lockVersion + 1 (a 2B grava com `where lockVersion = anterior`). */
  lockVersion: number;
  context: JsonObject;
  contextPatch: AppliedContextOp[];
  steps: TransitionStep[];
  /** Todos os efeitos, na ordem dos passos. */
  effects: RequestedEffect[];
}

export interface DecideInput {
  definition: CompiledWorkflowDefinition;
  state: WorkflowState;
  /** Validado com Zod dentro de decide(). */
  signal: WorkflowSignalInput;
  /** Relógio injetado — o motor nunca lê o relógio global. */
  now: Date;
}

/** Estado de um caso ainda não iniciado (entrada do START). */
export function initialWorkflowState(context: JsonObject = {}): WorkflowState {
  return {
    status: "ACTIVE",
    currentNodeKey: null,
    boardColumn: null,
    nodeVisit: 0,
    visits: {},
    context,
    lockVersion: 0,
  };
}
