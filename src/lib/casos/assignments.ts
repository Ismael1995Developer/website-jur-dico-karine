/**
 * Responsáveis do CASO (CaseAssignment) — sempre no caso RAIZ; subfluxos
 * (perícia, recurso, audiência) usam os do caso raiz e nunca têm vínculo
 * próprio. Papéis:
 *
 * - TITULAR: obrigatório no caso novo, SEMPRE User interno ACTIVE do
 *   escritório; nunca encerrado sozinho — só substituído;
 * - PROCESSUAL / EXECUTOR: opcionais; User interno ACTIVE ou Lawyer externo
 *   ativo do escritório; podem ser encerrados ou substituídos.
 *
 * O mesmo User pode ocupar vários papéis. Histórico nunca é apagado: trocar =
 * encerrar o vigente (endedAt, activeSlot NULL) e criar outro. Toda troca:
 * sobe à raiz → TRAVA A RAIZ (serializa com transições/CREATE_TASK do caso,
 * que leem os vínculos) → confere o vínculo esperado → encerra → cria com
 * INSERT ... ON CONFLICT DO NOTHING no activeSlot (0 linhas =
 * CASE_ROLE_CONFLICT, nunca P2002 numa transação abortada) → reatribui as
 * tarefas abertas que ainda estavam na atribuição AUTOMÁTICA anterior
 * (delegação manual é preservada) → AuditLog.
 */
import type { CaseAssignment, WorkflowInstance } from "@prisma/client";
import { recordAudit } from "@/lib/audit";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import type { JsonObject } from "@/lib/workflow/definition/types";
import type { Tx } from "@/lib/workflow/runtime";
import {
  loadAssignmentSnapshot,
  type AssignmentSnapshotEntry,
} from "./assignee";
import {
  CASE_ROLES,
  CASE_TRANSACTION,
  LIVE_CASE_STATUSES,
  isCaseRole,
  type CaseRole,
} from "./constants";
import { CaseError } from "./errors";
import {
  assertCaseInTenant,
  caseTreeIds,
  findRootInstance,
  lockInstance,
} from "./tree";
import {
  listOpenTasksOfTree,
  planTaskReassignments,
  type TaskReassignment,
} from "./workflow-tasks";

export type CasePerson = { userId: number } | { lawyerId: number };

export interface CaseAssignmentsInput {
  titular: { userId: number };
  processual?: CasePerson | null;
  executor?: CasePerson | null;
}

/** Papéis presentes → pessoa, com TITULAR obrigatório e interno. */
export type NormalizedAssignments = { TITULAR: { userId: number } } & Partial<
  Record<Exclude<CaseRole, "TITULAR">, CasePerson>
>;

const invalid = (message: string, details?: Record<string, unknown>) =>
  new CaseError("CASE_ASSIGNMENT_INVALID", message, details);

const conflict = (message: string, details?: Record<string, unknown>) =>
  new CaseError("CASE_ROLE_CONFLICT", message, details);

const activeSlot = (instanceId: number, role: CaseRole) =>
  `${instanceId}:${role}`;

/** Exatamente um entre userId (interno) e lawyerId (externo), id positivo. */
export function normalizeCasePerson(
  role: CaseRole,
  value: unknown,
): CasePerson {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid(
      `${role}: informe userId (usuário interno) ou lawyerId (advogado externo).`,
      { role },
    );
  }
  const { userId, lawyerId, ...rest } = value as Record<string, unknown>;
  const extra = Object.keys(rest);
  if (extra.length > 0) {
    throw invalid(`${role}: campo(s) não aceito(s): ${extra.join(", ")}.`, {
      role,
    });
  }
  const hasUser = userId !== undefined && userId !== null;
  const hasLawyer = lawyerId !== undefined && lawyerId !== null;
  if (hasUser === hasLawyer) {
    throw invalid(
      `${role}: informe exatamente um entre userId (usuário interno) e lawyerId (advogado externo).`,
      { role },
    );
  }
  const id = hasUser ? userId : lawyerId;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) {
    throw invalid(`${role}: id de pessoa inválido.`, { role });
  }
  if (role === "TITULAR" && !hasUser) {
    throw invalid(
      "TITULAR precisa ser usuário interno (não advogado externo).",
      {
        role,
      },
    );
  }
  return hasUser ? { userId: id } : { lawyerId: id };
}

/** Validação de FORMATO (pura). TITULAR obrigatório e interno. */
export function normalizeCaseAssignments(
  input: unknown,
): NormalizedAssignments {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw invalid("Informe os responsáveis do caso (TITULAR é obrigatório).");
  }
  const { titular, processual, executor, ...rest } = input as Record<
    string,
    unknown
  >;
  const extra = Object.keys(rest);
  if (extra.length > 0) {
    throw invalid(`Papel(éis) não aceito(s): ${extra.join(", ")}.`);
  }
  if (titular === undefined || titular === null) {
    throw invalid("TITULAR é obrigatório para abrir o caso.", {
      role: "TITULAR",
    });
  }
  const normalized: NormalizedAssignments = {
    TITULAR: normalizeCasePerson("TITULAR", titular) as { userId: number },
  };
  if (processual !== undefined && processual !== null) {
    normalized.PROCESSUAL = normalizeCasePerson("PROCESSUAL", processual);
  }
  if (executor !== undefined && executor !== null) {
    normalized.EXECUTOR = normalizeCasePerson("EXECUTOR", executor);
  }
  return normalized;
}

/** Forma canônica que vai no payload do START — entra no hash de
 * idempotência: mesma requestKey com outros responsáveis ⇒ reuso de chave. */
export function assignmentsPayload(
  assignments: NormalizedAssignments,
): JsonObject {
  const payload: JsonObject = {};
  for (const role of CASE_ROLES) {
    const person = assignments[role];
    if (person) payload[role] = { ...person };
  }
  return payload;
}

/** Pessoa existe, está ativa e é do MESMO escritório (tenant). */
export async function validateCasePerson(
  tx: Tx,
  tenantId: string,
  role: CaseRole,
  person: CasePerson,
): Promise<void> {
  if ("userId" in person) {
    const user = await tx.user.findUnique({
      where: { id: person.userId },
      select: {
        status: true,
        tenantMemberships: {
          where: { tenantId, active: true },
          select: { id: true },
        },
      },
    });
    if (!user) {
      throw invalid(`${role}: usuário #${person.userId} não existe.`, {
        role,
        ...person,
      });
    }
    if (user.status !== "ACTIVE") {
      throw invalid(`${role}: usuário #${person.userId} não está ativo.`, {
        role,
        ...person,
      });
    }
    if (user.tenantMemberships.length === 0) {
      throw invalid(
        `${role}: usuário #${person.userId} não pertence a este escritório.`,
        {
          role,
          ...person,
        },
      );
    }
    return;
  }
  if (role === "TITULAR") {
    throw invalid(
      "TITULAR precisa ser usuário interno (não advogado externo).",
      {
        role,
      },
    );
  }
  const lawyer = await tx.lawyer.findFirst({
    where: { id: person.lawyerId, tenantId },
    select: { active: true },
  });
  if (!lawyer) {
    throw invalid(
      `${role}: advogado externo #${person.lawyerId} não encontrado neste escritório.`,
      {
        role,
        ...person,
      },
    );
  }
  if (!lawyer.active) {
    throw invalid(
      `${role}: advogado externo #${person.lawyerId} está inativo.`,
      {
        role,
        ...person,
      },
    );
  }
}

export async function validateCaseAssignments(
  tx: Tx,
  tenantId: string,
  assignments: NormalizedAssignments,
): Promise<void> {
  for (const role of CASE_ROLES) {
    const person = assignments[role];
    if (person) await validateCasePerson(tx, tenantId, role, person);
  }
}

/** Vínculos iniciais do caso recém-criado (via beforeStartEffects — antes de
 * qualquer efeito do START). */
export async function createInitialAssignments(
  tx: Tx,
  args: {
    instance: Pick<WorkflowInstance, "id">;
    assignments: NormalizedAssignments;
    actorId: number | null;
    now: Date;
  },
): Promise<void> {
  const reason = "Abertura do caso";
  for (const role of CASE_ROLES) {
    const person = args.assignments[role];
    if (!person) continue;
    await tx.caseAssignment.create({
      data: {
        workflowInstanceId: args.instance.id,
        role,
        ...person,
        activeSlot: activeSlot(args.instance.id, role),
        startedAt: args.now,
        reason,
        createdById: args.actorId,
      },
    });
    await recordAudit(
      {
        actorId: args.actorId,
        action: "CASE_ASSIGN",
        entityType: "WorkflowInstance",
        entityId: args.instance.id,
        changes: { role, from: null, to: { ...person }, reason },
      },
      tx,
    );
  }
}

/** Vínculos vigentes do caso (sobe à raiz se receber um subfluxo). */
export async function listActiveAssignments(
  tx: Tx,
  instanceId: number,
): Promise<CaseAssignment[]> {
  const root = await findRootInstance(tx, instanceId);
  return tx.caseAssignment.findMany({
    where: { workflowInstanceId: root.id, endedAt: null },
    orderBy: { id: "asc" },
  });
}

export interface CaseRoleChangeInput {
  tenantId: string;
  /** Caso raiz ou qualquer subfluxo dele (a troca é sempre na raiz). */
  instanceId: number;
  role: CaseRole;
  actorId: number;
  reason?: string;
  /** Vínculo vigente que a tela viu (null = papel vazio). Divergente do
   * banco ⇒ CASE_ROLE_CONFLICT. */
  expectedAssignmentId?: number | null;
  now?: Date;
}

export interface CaseRoleChangeResult {
  rootInstanceId: number;
  ended: CaseAssignment | null;
  created: CaseAssignment | null;
  /** Tarefas abertas que estavam na atribuição automática anterior. */
  reassigned: TaskReassignment[];
}

type Mode = "ASSIGN" | "REPLACE" | "END";

const AUDIT_ACTION: Record<Mode, string> = {
  ASSIGN: "CASE_ASSIGN",
  REPLACE: "CASE_REASSIGN",
  END: "CASE_UNASSIGN",
};

const personOf = (entry: AssignmentSnapshotEntry): CasePerson =>
  entry.userId !== null
    ? { userId: entry.userId }
    : { lawyerId: entry.lawyerId! };

const samePerson = (entry: AssignmentSnapshotEntry, person: CasePerson) =>
  "userId" in person
    ? entry.userId === person.userId
    : entry.lawyerId === person.lawyerId;

async function changeCaseRole(
  db: DbClient,
  input: CaseRoleChangeInput,
  mode: Mode,
  rawPerson?: unknown,
): Promise<CaseRoleChangeResult> {
  if (!isCaseRole(input.role)) {
    throw invalid(`Papel inválido: ${String(input.role)}.`);
  }
  const { role } = input;
  if (mode === "END" && role === "TITULAR") {
    throw invalid(
      "TITULAR não pode ser encerrado: só substituído por outro usuário interno.",
      {
        role,
      },
    );
  }
  const person = mode === "END" ? null : normalizeCasePerson(role, rawPerson);
  const now = input.now ?? new Date();

  return runInTransaction(
    db,
    async (tx) => {
      const root = await findRootInstance(tx, input.instanceId);
      await assertCaseInTenant(tx, root, input.tenantId);
      await lockInstance(tx, root.id);
      const { status } = await tx.workflowInstance.findUniqueOrThrow({
        where: { id: root.id },
        select: { status: true },
      });
      if (!LIVE_CASE_STATUSES.includes(status)) {
        throw invalid(
          `Caso #${root.id} está ${status}: responsáveis não mudam mais.`,
          {
            instanceId: root.id,
          },
        );
      }

      const before = await loadAssignmentSnapshot(tx, root.id);
      const current = before.find((entry) => entry.role === role) ?? null;
      if (
        input.expectedAssignmentId !== undefined &&
        (current?.id ?? null) !== input.expectedAssignmentId
      ) {
        throw conflict(
          `${role} do caso #${root.id} mudou desde que foi carregado.`,
          {
            role,
            expected: input.expectedAssignmentId,
            current: current?.id ?? null,
          },
        );
      }
      if (mode === "ASSIGN" && current) {
        throw conflict(
          `${role} do caso #${root.id} já está ocupado — use a substituição.`,
          {
            role,
            current: current.id,
          },
        );
      }
      if (mode !== "ASSIGN" && !current) {
        throw conflict(`${role} do caso #${root.id} está vazio.`, { role });
      }
      if (
        mode === "REPLACE" &&
        current &&
        person &&
        samePerson(current, person)
      ) {
        return {
          rootInstanceId: root.id,
          ended: null,
          created: null,
          reassigned: [],
        };
      }
      if (person) await validateCasePerson(tx, input.tenantId, role, person);

      let ended: CaseAssignment | null = null;
      if (current) {
        const { count } = await tx.caseAssignment.updateMany({
          where: { id: current.id, endedAt: null },
          data: { endedAt: now, activeSlot: null },
        });
        if (count !== 1) {
          throw conflict(
            `${role} do caso #${root.id} foi encerrado por outra operação.`,
            {
              role,
            },
          );
        }
        ended = await tx.caseAssignment.findUniqueOrThrow({
          where: { id: current.id },
        });
      }

      let created: CaseAssignment | null = null;
      if (person) {
        const [row] = await tx.caseAssignment.createManyAndReturn({
          data: [
            {
              workflowInstanceId: root.id,
              role,
              ...person,
              activeSlot: activeSlot(root.id, role),
              startedAt: now,
              reason: input.reason ?? null,
              createdById: input.actorId,
            },
          ],
          skipDuplicates: true,
        });
        if (!row) {
          throw conflict(
            `Outro ${role} ficou ativo no caso #${root.id} ao mesmo tempo.`,
            {
              role,
            },
          );
        }
        created = row;
      }

      const after = await loadAssignmentSnapshot(tx, root.id);
      const tasks = await listOpenTasksOfTree(
        tx,
        await caseTreeIds(tx, root.id),
      );
      const reassigned = planTaskReassignments(tasks, before, after);
      for (const change of reassigned) {
        // Condicional ao responsável lido: não atropela delegação concorrente.
        await tx.legalAction.updateMany({
          where: { id: change.actionId, responsibleId: change.from },
          data: { responsibleId: change.to },
        });
      }

      await recordAudit(
        {
          actorId: input.actorId,
          action: AUDIT_ACTION[mode],
          entityType: "WorkflowInstance",
          entityId: root.id,
          changes: {
            role,
            from: current ? { ...personOf(current) } : null,
            to: person ? { ...person } : null,
            reason: input.reason ?? null,
            reassignedActions: reassigned.map((change) => ({ ...change })),
          },
        },
        tx,
      );
      return { rootInstanceId: root.id, ended, created, reassigned };
    },
    CASE_TRANSACTION,
  );
}

/** Ocupa um papel VAZIO (PROCESSUAL/EXECUTOR — o TITULAR nasce na abertura). */
export function assignCaseRole(
  db: DbClient,
  input: CaseRoleChangeInput & { person: CasePerson },
): Promise<CaseRoleChangeResult> {
  return changeCaseRole(db, input, "ASSIGN", input.person);
}

/** Substitui o vigente do papel (encerra + cria), mantendo o histórico. */
export function replaceCaseRole(
  db: DbClient,
  input: CaseRoleChangeInput & { person: CasePerson },
): Promise<CaseRoleChangeResult> {
  return changeCaseRole(db, input, "REPLACE", input.person);
}

/** Encerra PROCESSUAL/EXECUTOR (TITULAR nunca fica vazio). */
export function endCaseAssignment(
  db: DbClient,
  input: CaseRoleChangeInput,
): Promise<CaseRoleChangeResult> {
  return changeCaseRole(db, input, "END");
}
