/**
 * Tipos da camada de execução (Rodada 2B). O motor (2A) decide O QUE
 * acontece; o runtime garante COMO isso é persistido — transação, CAS de
 * lockVersion, idempotência, histórico e ledger de efeitos. Nada aqui conhece
 * regra jurídica.
 */
import type {
  Prisma,
  WorkflowDefinition,
  WorkflowInstance,
  WorkflowTransition,
} from "@prisma/client";
import type { CompiledWorkflowDefinition } from "../definition/compile";
import type { WorkflowNode } from "../definition/schema";
import type { JsonObject } from "../definition/types";
import type { SignalSource, WorkflowSignalInput } from "../engine/signals";
import type {
  DecisionResult,
  EffectKind,
  RequestedEffect,
  TransitionStep,
} from "../engine/types";

export type Tx = Prisma.TransactionClient;

/** Como o caso raiz começou (WorkflowInstance.startedVia). SUBFLOW é
 * reservado ao runtime (filho criado por SPAWN_SUBFLOW). */
export type RootStartedVia = "ATTENDANCE" | "MANUAL" | "CONTRACT" | "MIGRATION";

export type EffectOfKind<K extends EffectKind> = Extract<
  RequestedEffect,
  { kind: K }
>;

/** Objeto criado/alterado por um handler — vai para
 * WorkflowEffect.targetType/targetId. */
export interface EffectTarget {
  targetType: string;
  targetId: number;
}

export interface InstanceRef {
  id: number;
  clientId: number;
  attendanceId: number | null;
  processId: number | null;
  definitionId: number;
}

export interface DefinitionRef {
  id: number;
  key: string;
  version: number;
  /** WorkflowDefinition.name (imutável após PUBLISHED). */
  name: string;
}

export interface SpawnChildInput {
  /** Definition do filho já resolvida (key + versão do pai). */
  definition: WorkflowDefinition;
  subflowKey: string;
  spawnRef: string;
  /** Contexto inicial do filho, resolvido pelo motor (params do
   * SPAWN_SUBFLOW) — vira o WorkflowInstance.context em que ele nasce. */
  context: JsonObject;
}

/** Capacidades do runtime oferecidas aos handlers (evita que um handler
 * importe o próprio runtime). */
export interface RuntimeServices {
  spawnChild(input: SpawnChildInput): Promise<WorkflowInstance>;
}

export interface EffectContext {
  now: Date;
  actorId: number | null;
  /** Instância dona do efeito (a do ledger). */
  instance: InstanceRef;
  definition: DefinitionRef;
  /** A MESMA definition compilada com que o motor decidiu o passo — o
   * handler lê o grafo sem consultar WorkflowDefinition de novo. */
  compiledDefinition: CompiledWorkflowDefinition;
  /** Nó a que o efeito se refere (`effect.nodeKey`): a TASK recém-entrada
   * num CREATE_TASK, a TASK abandonada num COMPLETE_TASK etc. Identidade
   * estrutural — metadata (capability/assigneeRole) vem daqui. */
  node: WorkflowNode;
  /** WorkflowTransition do passo que pediu o efeito. */
  transitionId: number;
  /** Linha do ledger (WorkflowEffect) já reivindicada para este efeito. */
  ledgerId: number;
  services: RuntimeServices;
}

/**
 * Executa UMA alteração transacional (só PostgreSQL — nunca rede, e-mail ou
 * API externa: isso fica para depois do commit / outbox). Roda no máximo uma
 * vez por (instância, effectKey): o ledger garante.
 */
export interface EffectHandler<K extends EffectKind = EffectKind> {
  readonly kind: K;
  execute(
    tx: Tx,
    context: EffectContext,
    effect: EffectOfKind<K>,
  ): Promise<EffectTarget | null>;
}

/** kind → handler. Efeito sem handler = erro (rollback), nunca ignorado. */
export type EffectHandlerRegistry = {
  readonly [K in EffectKind]?: EffectHandler<K>;
};

export interface RuntimeOptions {
  /** Relógio injetável (testes); padrão: agora. */
  now?: Date;
  /** Padrão: só os handlers do domínio de workflow (SPAWN/CANCEL_SUBFLOW). */
  handlers?: EffectHandlerRegistry;
}

/**
 * Gancho do START de caso RAIZ: roda SÓ para a instância que ESTA chamada
 * acabou de criar — depois do INSERT reivindicado e antes de qualquer
 * histórico/efeito do START, na mesma transação. Falhou ⇒ rollback de tudo.
 * ALREADY_STARTED (retry) nunca o executa de novo. Ex.: a camada de casos
 * cria os responsáveis (CaseAssignment) antes de um CREATE_TASK do START.
 */
export type BeforeStartEffects = (
  tx: Tx,
  instance: WorkflowInstance,
) => Promise<void>;

export interface StartOptions extends RuntimeOptions {
  beforeStartEffects?: BeforeStartEffects;
}

export interface RuntimeContext {
  now: Date;
  handlers: EffectHandlerRegistry;
  /** Fila de conclusões de subfluxo desta operação (ver subflow-end.ts):
   * preenchida quando uma filha chega a END, esvaziada depois que TODOS os
   * efeitos da operação corrente rodaram. */
  subflowEnds: PendingSubflowEnd[];
}

/** Filha que terminou NORMALMENTE (END ⇒ CLOSED) e ainda não foi entregue
 * ao pai como SUBFLOW_ENDED. */
export interface PendingSubflowEnd {
  childInstanceId: number;
  parentInstanceId: number;
  subflowKey: string;
  /** closeReason do nó END da filha — vira `outcome` do sinal. */
  closeReason: string | null;
  /** WorkflowTransition que levou a filha ao END (entra na signalKey). */
  terminalTransitionId: number;
  actorId: number | null;
}

/** O que aconteceu com UMA conclusão de subfluxo entregue ao pai. */
export interface SubflowEndPropagation {
  childInstanceId: number;
  parentInstanceId: number;
  signalKey: string;
  spawnRef: string;
  outcome: string | null;
  /**
   * APPLIED: o pai andou. ALREADY_APPLIED: o pai já tinha recebido esta
   * conclusão (retry) — nada rodou de novo. NOT_ACCEPTED: o pai não aguarda
   * mais esta filha ("dispara e segue", ou já seguiu por outro caminho) e
   * nenhuma transição dele aceita o sinal — nada é gravado no pai.
   */
  status: "APPLIED" | "ALREADY_APPLIED" | "NOT_ACCEPTED";
  /** Transições gravadas no pai (vazio fora de APPLIED). */
  transitionIds: number[];
}

export interface EffectOutcome {
  effectKey: string;
  kind: EffectKind;
  transitionId: number;
  /** false = effectKey já estava no ledger: o handler NÃO rodou de novo. */
  executed: boolean;
  ledgerId: number | null;
  targetType: string | null;
  targetId: number | null;
}

export interface DispatchInput {
  instanceId: number;
  signal: WorkflowSignalInput;
  /** lockVersion que a UI/API viu. Divergente do banco ⇒ concorrência.
   * Sinais internos podem omitir — o CAS continua obrigatório. */
  expectedLockVersion?: number | null;
  /** Grava WorkflowTransition.judicialEventId no passo raiz. */
  judicialEventId?: number | null;
}

/** Um sinal aplicado a UMA instância (sem as conclusões de subfluxo que ele
 * possa ter provocado). */
export interface AppliedSignal {
  status: "APPLIED";
  instance: WorkflowInstance;
  /** Uma por TransitionStep, na ordem (id crescente). */
  transitions: WorkflowTransition[];
  effects: EffectOutcome[];
  decision: DecisionResult;
}

export interface AlreadyApplied {
  status: "ALREADY_APPLIED";
  instance: WorkflowInstance;
  originalTransitionId: number;
}

export type DispatchResult =
  | (AppliedSignal & {
      /** Conclusões de subfluxo entregues em cascata na MESMA transação
       * (filha → pai → avô...), na ordem em que foram entregues. */
      subflowEnds: SubflowEndPropagation[];
    })
  | AlreadyApplied;

export interface StartWorkflowInput {
  /**
   * Idempotência do START (obrigatória): chave ESTÁVEL gerada pela borda —
   * UUID criado ao iniciar a ação "Abrir caso" (reenviado em retry/duplo
   * clique), `migration:{source}:{sourceId}`, ou chave determinística de uma
   * integração. Mesma chave + mesma intenção ⇒ ALREADY_STARTED; mesma chave
   * + intenção diferente ⇒ START_REQUEST_KEY_REUSED (409).
   */
  requestKey: string;
  /** Versão EXATA (precisa estar PUBLISHED). */
  definitionId: number;
  clientId: number;
  attendanceId?: number | null;
  processId?: number | null;
  startedVia: RootStartedVia;
  context?: JsonObject;
  actorId?: number | null;
  /** Padrão: USER com actorId, senão SYSTEM. */
  source?: SignalSource;
  /** Payload do sinal START (pequeno; vai para o histórico). */
  payload?: JsonObject;
}

/** Instância recém-criada (caso raiz ou subfluxo), com histórico e efeitos. */
export interface StartedInstance {
  instance: WorkflowInstance;
  transitions: WorkflowTransition[];
  effects: EffectOutcome[];
  decision: DecisionResult;
}

export type StartResult =
  | (StartedInstance & {
      status: "STARTED";
      /** Ver DispatchResult (ex.: subfluxo que já nasce encerrado). */
      subflowEnds: SubflowEndPropagation[];
    })
  | {
      /** Mesma requestKey + mesma intenção: nada foi criado de novo. */
      status: "ALREADY_STARTED";
      /** Estado ATUAL do caso (pode ter andado desde o START). */
      instance: WorkflowInstance;
      /** WorkflowTransition START original. */
      originalTransitionId: number;
    };

/** Um passo e a linha de histórico que o registra. */
export interface PersistedStep {
  step: TransitionStep;
  transition: WorkflowTransition;
}
