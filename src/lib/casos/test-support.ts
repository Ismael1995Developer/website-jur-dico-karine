/**
 * Suporte dos testes de integração da camada de casos (PostgreSQL REAL — ver
 * src/lib/workflow/runtime/test-support.ts). NÃO é código de produção: só os
 * `*.integration.test.ts` de src/lib/casos importam daqui.
 *
 * Definitions: cópia do bundle Trabalhista v1 (mesmo conteúdo e validação)
 * com keys únicas `<prefixo>trabalhista`... — nunca as keys reais, que outras
 * suítes criam em paralelo. Em `inRollback` nada fica no banco; nos testes
 * com COMMIT real o bundle publicado fica (PUBLISHED é imutável por design).
 */
import { randomUUID } from "node:crypto";
import type { PrismaClient, WorkflowInstance } from "@prisma/client";
import { workflowKeys } from "@/lib/workflow/engine/keys";
import type { BundlePublication } from "@/lib/workflow/publication/plan";
import { publishWorkflowBundle } from "@/lib/workflow/publication/publish";
import { TRABALHISTA_PUBLICATION } from "@/lib/workflow/publication/trabalhista";
import type { Tx } from "@/lib/workflow/runtime";
import { NOW } from "@/lib/workflow/runtime/test-support";
import {
  TRABALHISTA_BUNDLE,
  TRABALHISTA_CATALOGS,
  validateWorkflowBundle,
} from "@/lib/workflow/templates/trabalhista";
import type { CaseAssignmentsInput } from "./assignments";
import { answerCaseDecision, dispatchCaseSignal } from "./case-signals";
import { openLegalCase } from "./open-case";

export {
  DB_TEST_OPTIONS,
  NOW,
  createTestPrisma,
  inRollback,
  isLocalDb,
} from "@/lib/workflow/runtime/test-support";

export type Db = Tx | PrismaClient;

export const uniquePrefix = (tag = "cs") =>
  `${tag}${randomUUID().slice(0, 8)}-`;

/** Bundle Trabalhista v1 com keys `<prefix><key>` (inclusive nas referências
 * de subfluxo) e a versão pedida — mesmo conteúdo, mesma validação. */
export function trabalhistaCopy(
  prefix: string,
  version = 1,
): BundlePublication {
  const keys = new Set(TRABALHISTA_BUNDLE.definitions.map((def) => def.key));
  const rename = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(rename)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([field, child]) => [
              field,
              field === "definitionKey" &&
              typeof child === "string" &&
              keys.has(child)
                ? prefix + child
                : rename(child),
            ]),
          )
        : value;
  return {
    bundle: {
      ...TRABALHISTA_BUNDLE,
      version,
      rootKey: prefix + TRABALHISTA_BUNDLE.rootKey,
      definitions: TRABALHISTA_BUNDLE.definitions.map((def) => ({
        ...def,
        key: prefix + def.key,
        version,
        definition: rename(def.definition),
      })),
    },
    validate: (bundle) => validateWorkflowBundle(bundle, TRABALHISTA_CATALOGS),
    rows: Object.fromEntries(
      Object.entries(TRABALHISTA_PUBLICATION.rows).map(([key, row]) => [
        prefix + key,
        row,
      ]),
    ),
  };
}

/** Publica (pelo publisher da 3D) a cópia do bundle; devolve a key raiz. */
export async function publishCaseBundle(
  db: Db,
  args: { prefix?: string; version?: number } = {},
) {
  const prefix = args.prefix ?? uniquePrefix();
  const result = await publishWorkflowBundle(
    db,
    trabalhistaCopy(prefix, args.version ?? 1),
    { now: NOW },
  );
  const byKey = new Map(result.definitions.map((def) => [def.key, def]));
  return {
    prefix,
    rootKey: `${prefix}trabalhista`,
    root: byKey.get(`${prefix}trabalhista`)!,
    definitions: result.definitions,
  };
}

/** Escritório completo e isolado: tenant, usuários (membros ativos, inativo,
 * de fora), advogado externo, cliente e atendimento. */
export async function createOffice(db: Db) {
  const suffix = randomUUID().slice(0, 8);
  const tenant = await db.tenant.create({
    data: { slug: `caso-${suffix}`, name: `Escritório ${suffix}` },
  });
  const user = async (
    name: string,
    {
      active = true,
      member = true,
    }: { active?: boolean; member?: boolean } = {},
  ) => {
    const row = await db.user.create({
      data: {
        name: `${name} ${suffix}`,
        email: `${name.toLowerCase()}-${suffix}@teste.local`,
        passwordHash: "x",
        status: active ? "ACTIVE" : "INACTIVE",
        active,
      },
    });
    if (member) {
      await db.tenantMembership.create({
        data: { tenantId: tenant.id, userId: row.id },
      });
    }
    return row;
  };
  const titular = await user("Titular");
  const executor = await user("Executor");
  const processual = await user("Processual");
  const other = await user("Outro");
  const inactive = await user("Inativo", { active: false });
  const outsider = await user("Forasteiro", { member: false });
  const lawyer = await db.lawyer.create({
    data: { tenantId: tenant.id, name: `Dr. Externo ${suffix}` },
  });
  const client = await db.client.create({
    data: { name: `Cliente ${suffix}`, tenantId: tenant.id },
  });
  const attendance = await db.attendance.create({
    data: { clientId: client.id, area: "trabalhista", tenantId: tenant.id },
  });
  return {
    tenant,
    tenantId: tenant.id,
    titular,
    executor,
    processual,
    other,
    inactive,
    outsider,
    lawyer,
    client,
    attendance,
  };
}

export type Office = Awaited<ReturnType<typeof createOffice>>;

export function openCase(
  db: Db,
  office: Office,
  args: {
    definitionKey: string;
    requestKey?: string;
    assignments?: CaseAssignmentsInput;
    attendanceId?: number;
  },
) {
  return openLegalCase(
    db,
    {
      tenantId: office.tenantId,
      attendanceId: args.attendanceId ?? office.attendance.id,
      definitionKey: args.definitionKey,
      requestKey: args.requestKey ?? `abrir-caso:${randomUUID()}`,
      assignments: args.assignments ?? {
        titular: { userId: office.titular.id },
      },
      actorId: office.titular.id,
    },
    { now: NOW },
  );
}

/** ANALISE_VIABILIDADE → SEGUIR (DOCUMENTOS_INICIAIS). */
export function seguir(db: Db, office: Office, instance: WorkflowInstance) {
  return answerCaseDecision(
    db,
    {
      tenantId: office.tenantId,
      instanceId: instance.id,
      nodeKey: instance.currentNodeKey,
      nodeVisit: instance.nodeVisit,
      optionKey: "SEGUIR",
      actorId: office.titular.id,
    },
    { now: NOW },
  );
}

/** Bundle publicado + escritório + caso aberto e respondido SEGUIR: o caso
 * está em DOCUMENTOS_INICIAIS com a tarefa (LegalAction) criada. */
export async function openAtDocumentos(
  db: Db,
  args: {
    bundle?: Awaited<ReturnType<typeof publishCaseBundle>>;
    office?: Office;
    assignments?: (office: Office) => CaseAssignmentsInput;
  } = {},
) {
  const bundle = args.bundle ?? (await publishCaseBundle(db));
  const office = args.office ?? (await createOffice(db));
  const opened = await openCase(db, office, {
    definitionKey: bundle.rootKey,
    assignments: args.assignments?.(office),
  });
  const decision = await seguir(db, office, opened.instance);
  const [task] = await tasksOf(db, opened.instance.id);
  return { bundle, office, instance: decision.instance, task };
}

/** Ação global do caso (encerrar, suspender...) com motivo. */
export function globalAction(
  db: Db,
  office: Office,
  instanceId: number,
  action: string,
  payload: Record<string, string> = { motivo: `motivo de ${action}` },
) {
  return dispatchCaseSignal(
    db,
    {
      tenantId: office.tenantId,
      instanceId,
      signal: {
        type: "GLOBAL_ACTION",
        signalKey: workflowKeys.globalAction(action, randomUUID()),
        action,
        payload,
        source: "USER",
        actorId: office.titular.id,
      },
    },
    { now: NOW },
  );
}

export function manualOverride(
  db: Db,
  office: Office,
  instanceId: number,
  targetNodeKey: string,
) {
  return dispatchCaseSignal(
    db,
    {
      tenantId: office.tenantId,
      instanceId,
      signal: {
        type: "MANUAL_OVERRIDE",
        signalKey: workflowKeys.manualOverride(randomUUID()),
        targetNodeKey,
        reason: "correção manual de rota (teste)",
        source: "USER",
        actorId: office.titular.id,
      },
    },
    { now: NOW },
  );
}

/** Tarefas (LegalAction) do caso, com etapa e checklist completo. */
export function tasksOf(db: Db, instanceId: number) {
  return db.legalAction.findMany({
    where: { workflowInstanceId: instanceId },
    include: {
      stage: { select: { key: true } },
      checklist: { orderBy: [{ position: "asc" }, { id: "asc" }] },
    },
    orderBy: { id: "asc" },
  });
}

export const taskRefOf = (nodeKey: string, visit = 1) =>
  workflowKeys.taskRef(nodeKey, visit);

/** Apaga TUDO que um teste com COMMIT real criou (ordem das FKs). Definitions
 * publicadas ficam (imutáveis). */
export async function purgeOffice(prisma: PrismaClient, office: Office) {
  const instances = await prisma.workflowInstance.findMany({
    where: { clientId: office.client.id },
    select: { id: true },
  });
  const ids = instances.map((row) => row.id);
  await prisma.legalAction.deleteMany({
    where: { clientId: office.client.id },
  });
  await prisma.workflowEffect.deleteMany({
    where: { instanceId: { in: ids } },
  });
  await prisma.caseAssignment.deleteMany({
    where: { workflowInstanceId: { in: ids } },
  });
  await prisma.workflowTransition.deleteMany({
    where: { instanceId: { in: ids } },
  });
  await prisma.workflowInstance.deleteMany({
    where: { id: { in: ids }, parentInstanceId: { not: null } },
  });
  await prisma.workflowInstance.deleteMany({ where: { id: { in: ids } } });
  await prisma.attendance.deleteMany({ where: { tenantId: office.tenantId } });
  await prisma.client.deleteMany({ where: { tenantId: office.tenantId } });
  await prisma.entityReminder.deleteMany({
    where: {
      assignedUserId: {
        in: [
          office.titular,
          office.executor,
          office.processual,
          office.other,
        ].map((u) => u.id),
      },
    },
  });
  await prisma.lawyer.deleteMany({ where: { tenantId: office.tenantId } });
  await prisma.user.deleteMany({
    where: {
      id: {
        in: [
          office.titular,
          office.executor,
          office.processual,
          office.other,
          office.inactive,
          office.outsider,
        ].map((u) => u.id),
      },
    },
  });
  await prisma.tenant.delete({ where: { id: office.tenantId } });
}
