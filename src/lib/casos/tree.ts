/**
 * Árvore do caso: raiz (caso jurídico, dona dos CaseAssignment) e subfluxos
 * (perícia, recurso, audiência — nunca têm vínculo próprio).
 */
import type { WorkflowInstance } from "@prisma/client";
import type { Tx } from "@/lib/workflow/runtime";
import { WorkflowRuntimeError } from "@/lib/workflow/runtime";

/** Mesmo teto de profundidade do runtime para árvores de subfluxo. */
const MAX_DEPTH = 32;

export async function loadInstanceOrThrow(
  tx: Tx,
  instanceId: number,
): Promise<WorkflowInstance> {
  const instance = await tx.workflowInstance.findUnique({
    where: { id: instanceId },
  });
  if (!instance) {
    throw new WorkflowRuntimeError(
      "INSTANCE_NOT_FOUND",
      `Caso #${instanceId} não encontrado.`,
      { instanceId },
    );
  }
  return instance;
}

/** Sobe `parentInstanceId` até o caso raiz (a própria, se já for raiz). */
export async function findRootInstance(
  tx: Tx,
  instanceId: number,
): Promise<WorkflowInstance> {
  let current = await loadInstanceOrThrow(tx, instanceId);
  for (let depth = 0; current.parentInstanceId !== null; depth++) {
    if (depth >= MAX_DEPTH) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `Árvore do caso #${instanceId} passou de ${MAX_DEPTH} níveis.`,
        { instanceId },
      );
    }
    current = await loadInstanceOrThrow(tx, current.parentInstanceId);
  }
  return current;
}

/** Raiz + todos os descendentes (subfluxos), em largura. */
export async function caseTreeIds(tx: Tx, rootId: number): Promise<number[]> {
  const ids = [rootId];
  let level = [rootId];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth >= MAX_DEPTH) {
      throw new WorkflowRuntimeError(
        "STATE_INCONSISTENT",
        `Árvore do caso #${rootId} passou de ${MAX_DEPTH} níveis.`,
        { rootId },
      );
    }
    const children = await tx.workflowInstance.findMany({
      where: { parentInstanceId: { in: level } },
      select: { id: true },
      orderBy: { id: "asc" },
    });
    level = children.map((child) => child.id);
    ids.push(...level);
  }
  return ids;
}

/**
 * Trava a linha da instância (FOR NO KEY UPDATE) até o fim da transação. Mesmo
 * modo do CAS do dispatch e da trava de ancestrais: operações de caso e
 * transições do workflow na mesma instância se serializam.
 */
export async function lockInstance(tx: Tx, instanceId: number): Promise<void> {
  const rows = await tx.$queryRaw<{ id: number }[]>`
    SELECT "id" FROM "WorkflowInstance" WHERE "id" = ${instanceId}
    FOR NO KEY UPDATE`;
  if (rows.length === 0) {
    throw new WorkflowRuntimeError(
      "INSTANCE_NOT_FOUND",
      `Caso #${instanceId} não encontrado.`,
      { instanceId },
    );
  }
}

/**
 * WorkflowInstance não tem tenantId: o escritório do caso é o do cliente.
 * Caso de outro tenant responde como inexistente (não vaza existência).
 */
export async function assertCaseInTenant(
  tx: Tx,
  instance: Pick<WorkflowInstance, "id" | "clientId">,
  tenantId: string,
): Promise<void> {
  const client = await tx.client.findFirst({
    where: { id: instance.clientId, tenantId },
    select: { id: true },
  });
  if (!client) {
    throw new WorkflowRuntimeError(
      "INSTANCE_NOT_FOUND",
      `Caso #${instance.id} não encontrado.`,
      { instanceId: instance.id },
    );
  }
}
