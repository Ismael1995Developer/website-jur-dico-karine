/**
 * openLegalCase — "Abrir caso" a partir de um Atendimento (Rodada 4A). Tudo
 * numa transação:
 *
 *   1. Atendimento lido DENTRO da transação, no tenant; o cliente do caso é
 *      o do atendimento (e precisa ser do mesmo tenant). A área do
 *      atendimento NÃO precisa bater com a da definition.
 *   2. Definition: requestKey JÁ usada ⇒ a definition ORIGINAL daquela
 *      instância (retry legítimo segue ALREADY_OPENED mesmo que uma versão
 *      nova tenha sido publicada depois); requestKey nova ⇒ maior versão
 *      PUBLISHED da key. Nenhum id nem versão fixos no código.
 *   3. Responsáveis normalizados (TITULAR obrigatório, User interno) vão no
 *      payload do START — entram no hash de idempotência: mesma requestKey
 *      com outros responsáveis ⇒ START_REQUEST_KEY_REUSED. Pessoas validadas
 *      no banco (ativas, do escritório) só para intenção NOVA.
 *   4. startWorkflowInstance (startedVia ATTENDANCE) com o registry da
 *      camada de casos; os CaseAssignment nascem no `beforeStartEffects` —
 *      antes de qualquer efeito do START (um template que comece em TASK já
 *      encontra os responsáveis).
 *
 * Um atendimento abre quantos casos quiser (cada "Abrir caso" gera a sua
 * requestKey). WorkflowInstance não tem tenantId: o isolamento vem do
 * cliente.
 */
import type {
  CaseAssignment,
  WorkflowDefinition,
  WorkflowInstance,
} from "@prisma/client";
import {
  AttendanceCrossTenantError,
  getAttendance,
} from "@/lib/atendimentos/repository";
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import {
  WorkflowRuntimeError,
  startWorkflowInstance,
  type Tx,
} from "@/lib/workflow/runtime";
import {
  assignmentsPayload,
  createInitialAssignments,
  listActiveAssignments,
  normalizeCaseAssignments,
  validateCaseAssignments,
  type CaseAssignmentsInput,
} from "./assignments";
import { CASE_TRANSACTION } from "./constants";
import { CaseError } from "./errors";
import { caseRuntimeOptions } from "./registry";

export interface OpenLegalCaseInput {
  tenantId: string;
  attendanceId: number;
  definitionKey: string;
  /** Chave estável da ação "Abrir caso" (UUID gerado pela tela e reenviado
   * em retry/duplo clique). */
  requestKey: string;
  assignments: CaseAssignmentsInput;
  actorId: number;
}

export interface CaseDefinitionSummary {
  id: number;
  key: string;
  version: number;
  name: string;
}

export type OpenLegalCaseResult =
  | {
      status: "OPENED";
      instance: WorkflowInstance;
      assignments: CaseAssignment[];
      definition: CaseDefinitionSummary;
    }
  | {
      status: "ALREADY_OPENED";
      instance: WorkflowInstance;
      assignments: CaseAssignment[];
      definition: CaseDefinitionSummary;
      originalTransitionId: number;
    };

const summary = (row: WorkflowDefinition): CaseDefinitionSummary => ({
  id: row.id,
  key: row.key,
  version: row.version,
  name: row.name,
});

/**
 * Qual definition este "Abrir caso" usa. Retry (requestKey já usada) ⇒ a da
 * instância original — nunca "a mais recente"; nova ⇒ maior PUBLISHED.
 */
export async function resolveStartDefinition(
  tx: Tx,
  args: { definitionKey: string; requestKey: string },
): Promise<{
  definition: WorkflowDefinition;
  via: "REQUEST_KEY" | "LATEST_PUBLISHED";
}> {
  const existing = await tx.workflowInstance.findUnique({
    where: { startRequestKey: args.requestKey },
    select: { id: true, definition: true },
  });
  if (existing) {
    if (existing.definition.key !== args.definitionKey) {
      throw new WorkflowRuntimeError(
        "START_REQUEST_KEY_REUSED",
        `requestKey "${args.requestKey}" já abriu o caso #${existing.id} com outra definition ("${existing.definition.key}").`,
        { requestKey: args.requestKey, instanceId: existing.id },
      );
    }
    return { definition: existing.definition, via: "REQUEST_KEY" };
  }

  const latest = await tx.workflowDefinition.findFirst({
    where: { key: args.definitionKey, status: "PUBLISHED" },
    orderBy: { version: "desc" },
  });
  if (latest) return { definition: latest, via: "LATEST_PUBLISHED" };

  const any = await tx.workflowDefinition.findFirst({
    where: { key: args.definitionKey },
    orderBy: { version: "desc" },
    select: { id: true, version: true, status: true },
  });
  if (any) {
    throw new WorkflowRuntimeError(
      "DEFINITION_NOT_STARTABLE",
      `Nenhuma versão PUBLISHED de "${args.definitionKey}" (a mais recente, v${any.version}, está ${any.status}).`,
      {
        definitionKey: args.definitionKey,
        definitionId: any.id,
        status: any.status,
      },
    );
  }
  throw new CaseError(
    "CASE_DEFINITION_NOT_FOUND",
    `Nenhum workflow "${args.definitionKey}" cadastrado.`,
    { definitionKey: args.definitionKey },
  );
}

export async function openLegalCase(
  db: DbClient,
  input: OpenLegalCaseInput,
  options: { now?: Date } = {},
): Promise<OpenLegalCaseResult> {
  const assignments = normalizeCaseAssignments(input.assignments);
  const requestKey =
    typeof input.requestKey === "string" ? input.requestKey.trim() : "";
  if (requestKey.length === 0) {
    throw new WorkflowRuntimeError(
      "INVALID_START_REQUEST",
      'requestKey é obrigatória: a tela gera uma chave estável por ação "Abrir caso".',
    );
  }
  const now = options.now ?? new Date();

  return runInTransaction(
    db,
    async (tx) => {
      const attendance = await getAttendance(
        input.attendanceId,
        input.tenantId,
        tx,
      );
      if (!attendance) {
        throw new AttendanceCrossTenantError("Atendimento não encontrado.");
      }
      const client = await tx.client.findFirst({
        where: { id: attendance.clientId, tenantId: input.tenantId },
        select: { id: true },
      });
      if (!client) {
        throw new AttendanceCrossTenantError(
          "Cliente do atendimento não encontrado neste escritório.",
        );
      }

      const { definition, via } = await resolveStartDefinition(tx, {
        definitionKey: input.definitionKey,
        requestKey,
      });
      // Intenção nova: pessoas precisam existir, estar ativas e ser do
      // escritório. Retry: a idempotência do START decide (mesmo conteúdo ⇒
      // ALREADY_STARTED, outro ⇒ reuso de chave) sem revalidar pessoas.
      if (via === "LATEST_PUBLISHED") {
        await validateCaseAssignments(tx, input.tenantId, assignments);
      }

      const result = await startWorkflowInstance(
        tx,
        {
          requestKey,
          definitionId: definition.id,
          clientId: attendance.clientId,
          attendanceId: attendance.id,
          processId: null,
          startedVia: "ATTENDANCE",
          actorId: input.actorId,
          source: "USER",
          payload: { assignments: assignmentsPayload(assignments) },
        },
        {
          ...caseRuntimeOptions(now),
          beforeStartEffects: (hookTx, instance) =>
            createInitialAssignments(hookTx, {
              instance,
              assignments,
              actorId: input.actorId,
              now,
            }),
        },
      );

      const active = await listActiveAssignments(tx, result.instance.id);
      return result.status === "STARTED"
        ? {
            status: "OPENED",
            instance: result.instance,
            assignments: active,
            definition: summary(definition),
          }
        : {
            status: "ALREADY_OPENED",
            instance: result.instance,
            assignments: active,
            definition: summary(definition),
            originalTransitionId: result.originalTransitionId,
          };
    },
    CASE_TRANSACTION,
  );
}
