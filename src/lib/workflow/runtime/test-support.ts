/**
 * Suporte dos testes de integração do runtime (PostgreSQL REAL). NÃO é
 * código de produção — só os `*.integration.test.ts` importam daqui.
 *
 * Banco: WORKFLOW_DB_TEST_URL, só localhost/127.0.0.1 (banco descartável já
 * migrado com `prisma migrate deploy`). Sem a variável, as suítes são puladas.
 *
 * Padrão: cada teste roda dentro de uma transação SEMPRE desfeita
 * (`inRollback`) e passa o TransactionClient ao runtime — que compõe a
 * transação do chamador. Os poucos testes que precisam de commit real
 * (concorrência, rollback do próprio runtime) ficam em
 * transactions.integration.test.ts e limpam o que criam.
 */
import { randomUUID } from "node:crypto";
import type {
  PrismaClient,
  Prisma,
  WorkflowDefinition,
  WorkflowInstance,
} from "@prisma/client";
import { PrismaClient as Client } from "@prisma/client";
import { computeDefinitionChecksum } from "../definition/versioning";
import { workflowKeys } from "../engine/keys";
import type { WorkflowSignalInput } from "../engine/signals";
import type { EffectKind, RequestedEffect } from "../engine/types";
import { TEST_FIXTURE_DEFINITION_JSON } from "../templates/test-fixture";
import { dispatchWorkflow } from "./dispatch";
import { createEffectRegistry } from "./effect-registry";
import { startWorkflowInstance } from "./start";
import type {
  EffectHandler,
  EffectHandlerRegistry,
  StartResult,
  Tx,
} from "./types";

export const dbUrl = process.env.WORKFLOW_DB_TEST_URL ?? "";
export const isLocalDb = /@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl);
/** Postgres em Docker (Windows) é lento para o timeout padrão de 5 s. */
export const DB_TEST_OPTIONS = { timeout: 60_000 };

export function createTestPrisma(): PrismaClient {
  return new Client({ datasources: { db: { url: dbUrl } } });
}

class Rollback extends Error {
  constructor() {
    super("rollback-intencional");
  }
}

/** Roda `fn` numa transação que é SEMPRE desfeita no fim. */
export async function inRollback<T>(
  prisma: PrismaClient,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new Rollback();
      },
      { timeout: 60_000, maxWait: 20_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  return result as T;
}

export const NOW = new Date("2026-09-29T12:00:00.000Z");
/** `NOW` + `minutes`. */
export const at = (minutes: number) =>
  new Date(NOW.getTime() + minutes * 60_000);

/** requestKey de START nova (o que a UI gera ao iniciar "Abrir caso"). */
export const newRequestKey = () => `teste:${randomUUID()}`;

type Started = Extract<StartResult, { status: "STARTED" }>;
/** Estreita o resultado do START para STARTED (falha se não for). */
export function started(result: StartResult): Started {
  if (result.status !== "STARTED") {
    throw new Error(`START deveria criar o caso, veio ${result.status}`);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Definitions (fixtures genéricas — NÃO são template jurídico)
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

/** Fixture da 2A com o SUBFLOW EXAME apontando para `childKey`. */
export function rootJson(childKey: string): Json {
  const json = structuredClone(TEST_FIXTURE_DEFINITION_JSON) as Json & {
    nodes: Json[];
  };
  const exame = json.nodes.find((node) => node.key === "EXAME") as {
    subflow: { definitionKey: string };
  };
  exame.subflow.definitionKey = childKey;
  return json;
}

/** Subfluxo: espera o laudo e termina em um de três END — LAUDO_JUNTADO ⇒
 * CONCLUIDO (closeReason CONCLUIDO), LAUDO_IMPUGNADO ⇒ REFAZER (closeReason
 * REFAZER), DOMAIN_EVENT DISPENSADO ⇒ DISPENSADO (sem closeReason). Com
 * `coletaKey`, dispara ("dispara e segue") um neto ao começar. */
export function exameJson(coletaKey?: string): Json {
  return {
    initialNode: "AGUARDAR_LAUDO",
    nodes: [
      {
        key: "AGUARDAR_LAUDO",
        type: "WAIT",
        label: "Aguardando laudo",
        boardColumn: "PERICIA",
        ...(coletaKey && {
          onEnter: [
            {
              kind: "SPAWN_SUBFLOW",
              key: "coleta",
              subflow: { definitionKey: coletaKey, subflowKey: "COLETA" },
            },
          ],
        }),
        transitions: [
          { on: "JUDICIAL_EVENT", event: "LAUDO_JUNTADO", to: "CONCLUIDO" },
          { on: "JUDICIAL_EVENT", event: "LAUDO_IMPUGNADO", to: "REFAZER" },
          { on: "DOMAIN_EVENT", event: "DISPENSADO", to: "DISPENSADO" },
        ],
      },
      {
        key: "CONCLUIDO",
        type: "END",
        label: "Concluído",
        boardColumn: "PERICIA",
        closeReason: "CONCLUIDO",
      },
      {
        key: "REFAZER",
        type: "END",
        label: "Refazer",
        boardColumn: "PERICIA",
        closeReason: "REFAZER",
      },
      {
        key: "DISPENSADO",
        type: "END",
        label: "Dispensado",
        boardColumn: "PERICIA",
      },
    ],
  };
}

const LIFECYCLE_GLOBALS = [
  {
    key: "SUSPENDER",
    on: "GLOBAL_ACTION",
    action: "SUSPEND",
    lifecycle: "SUSPEND",
  },
  {
    key: "RETOMAR",
    on: "GLOBAL_ACTION",
    action: "RESUME",
    lifecycle: "RESUME",
  },
];

/** Subfluxo intermediário: já nasce num nó SUBFLOW que ESPERA o neto
 * (`coletaKey`) e termina (CONCLUIDO) quando ele termina. Pode ser suspenso
 * sozinho (SUSPEND/RESUME). */
export function etapaJson(coletaKey: string): Json {
  return {
    initialNode: "COLETA",
    nodes: [
      {
        key: "COLETA",
        type: "SUBFLOW",
        label: "Coleta",
        boardColumn: "ETAPA",
        subflow: { definitionKey: coletaKey, subflowKey: "COLETA" },
        transitions: [{ on: "SUBFLOW_ENDED", to: "CONCLUIDO" }],
      },
      {
        key: "CONCLUIDO",
        type: "END",
        label: "Concluído",
        boardColumn: "ETAPA",
        closeReason: "CONCLUIDO",
      },
    ],
    globalTransitions: LIFECYCLE_GLOBALS,
  };
}

/** Subfluxo com uma TAREFA; termina (CONCLUIDO) quando ela é concluída.
 * Pode ser suspenso sozinho (SUSPEND/RESUME). */
export const TAREFA_JSON: Json = {
  initialNode: "FAZER",
  nodes: [
    {
      key: "FAZER",
      type: "TASK",
      label: "Fazer",
      boardColumn: "TAREFA",
      task: { title: "Fazer" },
      transitions: [{ on: "TASK_COMPLETED", to: "FIM" }],
    },
    {
      key: "FIM",
      type: "END",
      label: "Fim",
      boardColumn: "TAREFA",
      closeReason: "CONCLUIDO",
    },
  ],
  globalTransitions: LIFECYCLE_GLOBALS,
};

/** Subfluxo que já nasce encerrado (START → AUTO → END `closeReason`). */
export function instantaneoJson(closeReason: string): Json {
  return {
    initialNode: "PASSAR",
    nodes: [
      {
        key: "PASSAR",
        type: "AUTO",
        label: "Passar",
        boardColumn: "RAPIDO",
        transitions: [{ on: "AUTO", to: "FIM" }],
      },
      {
        key: "FIM",
        type: "END",
        label: "Fim",
        boardColumn: "RAPIDO",
        closeReason,
      },
    ],
  };
}

export const COLETA_JSON: Json = {
  initialNode: "AGUARDAR_COLETA",
  nodes: [
    {
      key: "AGUARDAR_COLETA",
      type: "WAIT",
      label: "Aguardando coleta",
      boardColumn: "COLETA",
      transitions: [{ on: "DOMAIN_EVENT", event: "COLETADO", to: "FIM" }],
    },
    { key: "FIM", type: "END", label: "Fim", boardColumn: "COLETA" },
  ],
};

/** Raiz que dispara DUAS perícias "dispara e segue" do mesmo tipo. */
export function periciasJson(childKey: string): Json {
  const spawn = (key: string) => ({
    kind: "SPAWN_SUBFLOW",
    key,
    subflow: { definitionKey: childKey, subflowKey: "EXAME" },
  });
  return {
    initialNode: "PEDIR",
    nodes: [
      {
        key: "PEDIR",
        type: "TASK",
        label: "Pedir perícias",
        boardColumn: "PERICIAS",
        task: { title: "Pedir perícias" },
        transitions: [
          {
            on: "TASK_COMPLETED",
            to: "AGUARDAR",
            effects: [spawn("pericia-medica"), spawn("pericia-tecnica")],
          },
        ],
      },
      {
        key: "AGUARDAR",
        type: "WAIT",
        label: "Aguardando perícias",
        boardColumn: "PERICIAS",
        transitions: [
          { on: "DOMAIN_EVENT", event: "ENCERRAR", to: "FIM" },
          // Mudança comum de nó (não encerra o caso).
          { on: "DOMAIN_EVENT", event: "REVISAR", to: "REVISAO" },
        ],
      },
      {
        key: "REVISAO",
        type: "WAIT",
        label: "Em revisão",
        boardColumn: "PERICIAS",
        transitions: [{ on: "DOMAIN_EVENT", event: "ENCERRAR", to: "FIM" }],
      },
      {
        key: "FIM",
        type: "END",
        label: "Fim",
        boardColumn: "FIM",
        closeReason: "CONCLUIDO",
      },
    ],
  };
}

/**
 * Raiz que passa contexto EXPLÍCITO aos filhos (`subflow.context`):
 * - DOMAIN_EVENT PERICIA ⇒ SPAWN "dispara e segue" (subflowKey PERICIA) com
 *   literal, fato do sinal e fato do contexto do pai;
 * - DOMAIN_EVENT EXAME ⇒ nó SUBFLOW (aguarda) com fato do sinal.
 */
export function contextoJson(childKey: string): Json {
  return {
    initialNode: "AGUARDAR",
    nodes: [
      {
        key: "AGUARDAR",
        type: "WAIT",
        label: "Aguardando",
        boardColumn: "RAIZ",
        transitions: [
          {
            on: "DOMAIN_EVENT",
            event: "PERICIA",
            to: "AGUARDAR",
            effects: [
              {
                kind: "SPAWN_SUBFLOW",
                key: "pericia",
                subflow: {
                  definitionKey: childKey,
                  subflowKey: "PERICIA",
                  context: [
                    { op: "SET", path: "pericia.origem", value: "EVENTO" },
                    {
                      op: "SET",
                      path: "pericia.tipo",
                      value: { $fact: "$signal.payload.tipo" },
                    },
                    {
                      op: "SET",
                      path: "cliente.id",
                      value: { $fact: "cliente.id" },
                    },
                  ],
                },
              },
            ],
          },
          { on: "DOMAIN_EVENT", event: "EXAME", to: "EXAME" },
          { on: "DOMAIN_EVENT", event: "ENCERRAR", to: "FIM" },
        ],
      },
      { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
      {
        key: "EXAME",
        type: "SUBFLOW",
        label: "Exame",
        boardColumn: "RAIZ",
        subflow: {
          definitionKey: childKey,
          subflowKey: "EXAME",
          context: [
            {
              op: "SET",
              path: "exame.solicitante",
              value: { $fact: "$signal.payload.solicitante" },
            },
          ],
        },
        transitions: [{ on: "SUBFLOW_ENDED", to: "AGUARDAR" }],
      },
    ],
  };
}

/** START cai numa cadeia AUTO (2 passos) antes de esperar. */
export const AUTO_START_JSON: Json = {
  initialNode: "ROTEAR",
  nodes: [
    {
      key: "ROTEAR",
      type: "AUTO",
      label: "Rotear",
      boardColumn: "TRIAGEM",
      transitions: [{ on: "AUTO", to: "CLASSIFICAR" }],
    },
    {
      key: "CLASSIFICAR",
      type: "AUTO",
      label: "Classificar",
      boardColumn: "TRIAGEM",
      transitions: [
        {
          on: "AUTO",
          to: "ESPERAR",
          context: [{ op: "SET", path: "classificado", value: true }],
        },
      ],
    },
    {
      key: "ESPERAR",
      type: "WAIT",
      label: "Esperar",
      boardColumn: "ESPERA",
      transitions: [{ on: "DOMAIN_EVENT", event: "OK", to: "FIM" }],
    },
    { key: "FIM", type: "END", label: "Fim", boardColumn: "FIM" },
  ],
};

export async function createDefinition(
  db: Tx | PrismaClient,
  args: {
    key: string;
    version: number;
    json: Json;
    status?: "DRAFT" | "PUBLISHED" | "RETIRED";
  },
): Promise<WorkflowDefinition> {
  const status = args.status ?? "PUBLISHED";
  const published = status !== "DRAFT";
  return db.workflowDefinition.create({
    data: {
      key: args.key,
      version: args.version,
      area: "trabalhista",
      name: args.key,
      status,
      engineVersion: 1,
      definition: args.json as Prisma.InputJsonObject,
      checksum: published ? computeDefinitionChecksum(args.json) : null,
      publishedAt: published ? NOW : null,
    },
  });
}

export async function createCaseParties(db: Tx | PrismaClient) {
  const client = await db.client.create({ data: { name: "Cliente WF 2B" } });
  const process = await db.process.create({
    data: {
      clientId: client.id,
      area: "trabalhista",
      status: "pre_protocolo",
    },
  });
  return { client, process };
}

/**
 * Caso raiz com árvore de subfluxos, numa transação de teste. Definitions:
 * `{prefix}-root` (padrão: fixture da 2A, cujo SUBFLOW EXAME abre
 * `{prefix}-filho`), `{prefix}-filho` (padrão: exameJson) e, opcional,
 * `{prefix}-neto`.
 */
export async function subflowCase(
  tx: Tx,
  opts: { prefix: string; root?: Json; child?: Json; grandchild?: Json },
) {
  const rootDef = await createDefinition(tx, {
    key: `${opts.prefix}-root`,
    version: 1,
    json: opts.root ?? rootJson(`${opts.prefix}-filho`),
  });
  await createDefinition(tx, {
    key: `${opts.prefix}-filho`,
    version: 1,
    json: opts.child ?? exameJson(),
  });
  if (opts.grandchild) {
    await createDefinition(tx, {
      key: `${opts.prefix}-neto`,
      version: 1,
      json: opts.grandchild,
    });
  }
  const parties = await createCaseParties(tx);
  const fakes = fakeHandlers();
  const runtime = { now: NOW, handlers: fakes.registry };
  const { instance } = started(
    await startWorkflowInstance(
      tx,
      {
        requestKey: newRequestKey(),
        definitionId: rootDef.id,
        clientId: parties.client.id,
        processId: parties.process.id,
        startedVia: "ATTENDANCE",
      },
      runtime,
    ),
  );
  const id = instance.id;
  const send = (instanceId: number, signal: WorkflowSignalInput) =>
    dispatchWorkflow(tx, { instanceId, signal }, runtime);
  const reload = (instanceId = id) =>
    tx.workflowInstance.findUniqueOrThrow({ where: { id: instanceId } });
  const childrenOf = (parentInstanceId = id) =>
    tx.workflowInstance.findMany({
      where: { parentInstanceId },
      orderBy: { id: "asc" },
    });
  const subflowEndedRows = (instanceId = id) =>
    tx.workflowTransition.findMany({
      where: { instanceId, signalType: "SUBFLOW_ENDED" },
      orderBy: { id: "asc" },
    });
  /** COLETAR → AVALIAR → SIM → AGUARDAR → EXAME (dispara o filho). */
  const toExame = async () => {
    await send(id, signals.taskDone(await reload()));
    await send(id, signals.answer(await reload(), "SIM"));
    return send(id, signals.domain("EXAME_SOLICITADO", 1));
  };
  return {
    id,
    parties,
    fakes,
    send,
    reload,
    childrenOf,
    subflowEndedRows,
    toExame,
  };
}

// ---------------------------------------------------------------------------
// Handlers fake para os efeitos ainda não integrados (Rodada 4)
// ---------------------------------------------------------------------------

export const FAKE_KINDS = [
  "CREATE_TASK",
  "COMPLETE_TASK",
  "CREATE_DEADLINE",
  "CREATE_HEARING",
  "CREATE_REMINDER",
  "SET_PROCESS_STATUS",
] as const;
type FakeKind = (typeof FAKE_KINDS)[number];

export interface FakeCall {
  kind: EffectKind;
  effectKey: string;
  instanceId: number;
}

/** Registra as chamadas em memória (não cria nada no banco); `failOn`
 * simula falha do handler daquele kind. */
export function fakeHandlers(options: { failOn?: FakeKind } = {}): {
  registry: EffectHandlerRegistry;
  calls: FakeCall[];
} {
  const calls: FakeCall[] = [];
  const fake = <K extends FakeKind>(kind: K): EffectHandler<K> => ({
    kind,
    async execute(_tx, context, effect) {
      if (options.failOn === kind) {
        throw new Error(`falha simulada no handler ${kind}`);
      }
      calls.push({
        kind,
        // Com K genérico o Extract não resolve; todo efeito tem effectKey.
        effectKey: (effect as RequestedEffect).effectKey,
        instanceId: context.instance.id,
      });
      return null;
    },
  });
  const registry = createEffectRegistry({
    CREATE_TASK: fake("CREATE_TASK"),
    COMPLETE_TASK: fake("COMPLETE_TASK"),
    CREATE_DEADLINE: fake("CREATE_DEADLINE"),
    CREATE_HEARING: fake("CREATE_HEARING"),
    CREATE_REMINDER: fake("CREATE_REMINDER"),
    SET_PROCESS_STATUS: fake("SET_PROCESS_STATUS"),
  });
  return { registry, calls };
}

// ---------------------------------------------------------------------------
// Sinais a partir do estado gravado
// ---------------------------------------------------------------------------

export const signals = {
  taskDone: (instance: WorkflowInstance, taskId = 1): WorkflowSignalInput => ({
    type: "TASK_COMPLETED",
    signalKey: workflowKeys.taskCompleted(taskId),
    taskRef: workflowKeys.taskRef(instance.currentNodeKey, instance.nodeVisit),
    taskId,
    source: "USER",
  }),
  answer: (
    instance: WorkflowInstance,
    optionKey: string,
  ): WorkflowSignalInput => ({
    type: "DECISION_ANSWERED",
    signalKey: workflowKeys.decision(
      instance.currentNodeKey,
      instance.nodeVisit,
    ),
    nodeKey: instance.currentNodeKey,
    nodeVisit: instance.nodeVisit,
    optionKey,
    source: "USER",
  }),
  domain: (
    eventType: string,
    entityId: number,
    payload?: Record<string, string>,
  ): WorkflowSignalInput => ({
    type: "DOMAIN_EVENT",
    signalKey: workflowKeys.domainEvent(eventType, entityId),
    eventType,
    entityId,
    payload,
    source: "SYSTEM",
  }),
  global: (action: string, requestKey: string): WorkflowSignalInput => ({
    type: "GLOBAL_ACTION",
    signalKey: workflowKeys.globalAction(action, requestKey),
    action,
    source: "USER",
  }),
  judicial: (eventType: string, eventId: number): WorkflowSignalInput => ({
    type: "JUDICIAL_EVENT",
    signalKey: workflowKeys.judicialEvent(eventId),
    eventType,
    source: "API",
  }),
};
