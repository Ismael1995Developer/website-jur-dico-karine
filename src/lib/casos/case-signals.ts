/**
 * Sinais do CASO vindos de pessoas (Rodada 4A): decisão, ação global
 * (encerrar, suspender...) e override manual — sempre com o registry da
 * camada de casos e com o caso conferido no tenant. Sem rota e sem RBAC
 * ainda (a API da próxima etapa chama isto depois de autorizar).
 *
 * TASK_COMPLETED NÃO passa por aqui: conclusão de tarefa é só
 * `completeWorkflowTask` (que atualiza a LegalAction na mesma transação).
 * SUBFLOW_ENDED, JUDICIAL_EVENT, DOMAIN_EVENT e START também não — cada um
 * tem a sua operação própria.
 */
import { runInTransaction, type DbClient } from "@/lib/db-transaction";
import { workflowKeys } from "@/lib/workflow/engine/keys";
import type { WorkflowSignalInput } from "@/lib/workflow/engine/signals";
import type { JsonObject } from "@/lib/workflow/definition/types";
import {
  WorkflowRuntimeError,
  dispatchWorkflow,
  type DispatchResult,
} from "@/lib/workflow/runtime";
import { CASE_TRANSACTION } from "./constants";
import { caseRuntimeOptions } from "./registry";
import { assertCaseInTenant, loadInstanceOrThrow } from "./tree";

const CASE_SIGNAL_TYPES: ReadonlySet<string> = new Set([
  "DECISION_ANSWERED",
  "GLOBAL_ACTION",
  "MANUAL_OVERRIDE",
]);

export type CaseSignalInput = Extract<
  WorkflowSignalInput,
  { type: "DECISION_ANSWERED" | "GLOBAL_ACTION" | "MANUAL_OVERRIDE" }
>;

export async function dispatchCaseSignal(
  db: DbClient,
  input: {
    tenantId: string;
    instanceId: number;
    signal: CaseSignalInput;
    expectedLockVersion?: number | null;
  },
  options: { now?: Date } = {},
): Promise<DispatchResult> {
  const type = (input.signal as { type?: unknown }).type;
  if (typeof type !== "string" || !CASE_SIGNAL_TYPES.has(type)) {
    throw new WorkflowRuntimeError(
      "INTERNAL_SIGNAL_ONLY",
      type === "TASK_COMPLETED"
        ? "Conclusão de tarefa só pela operação de conclusão (completeWorkflowTask), que atualiza a ação junto."
        : `Sinal ${String(type)} não é aceito como ação do caso.`,
      { type, instanceId: input.instanceId },
    );
  }
  return runInTransaction(
    db,
    async (tx) => {
      const instance = await loadInstanceOrThrow(tx, input.instanceId);
      await assertCaseInTenant(tx, instance, input.tenantId);
      return dispatchWorkflow(
        tx,
        {
          instanceId: input.instanceId,
          signal: input.signal,
          expectedLockVersion: input.expectedLockVersion,
        },
        caseRuntimeOptions(options.now),
      );
    },
    CASE_TRANSACTION,
  );
}

/** Responde a decisão ATUAL do caso (nó + visita que a tela mostrou). */
export function answerCaseDecision(
  db: DbClient,
  input: {
    tenantId: string;
    instanceId: number;
    nodeKey: string;
    nodeVisit: number;
    optionKey: string;
    otherText?: string;
    payload?: JsonObject;
    actorId: number;
    expectedLockVersion?: number | null;
  },
  options: { now?: Date } = {},
): Promise<DispatchResult> {
  return dispatchCaseSignal(
    db,
    {
      tenantId: input.tenantId,
      instanceId: input.instanceId,
      expectedLockVersion: input.expectedLockVersion,
      signal: {
        type: "DECISION_ANSWERED",
        signalKey: workflowKeys.decision(input.nodeKey, input.nodeVisit),
        nodeKey: input.nodeKey,
        nodeVisit: input.nodeVisit,
        optionKey: input.optionKey,
        ...(input.otherText !== undefined && { otherText: input.otherText }),
        ...(input.payload !== undefined && { payload: input.payload }),
        source: "USER",
        actorId: input.actorId,
      },
    },
    options,
  );
}
