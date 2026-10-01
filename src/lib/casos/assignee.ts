/**
 * Resolver de responsável: papel do nó (metadata.assigneeRole) → User
 * interno que vira LegalAction.responsibleId. Fonte ÚNICA: CaseAssignment
 * ativo do caso RAIZ — nunca Process.responsibleLawyerId, nunca
 * Attendance.responsibleLawyerId, nunca um id inventado.
 *
 *   papel com User ACTIVE        ⇒ ele (ROLE)
 *   papel com Lawyer externo     ⇒ TITULAR (fallback) + external.lawyerId
 *   papel com User não-ACTIVE    ⇒ TITULAR (fallback)
 *   papel vazio                  ⇒ TITULAR (fallback)
 *   sem TITULAR User ACTIVE      ⇒ null (UNASSIGNED)
 *
 * LegalAction.responsibleId só aceita User: o executor externo continua
 * visível pelo CaseAssignment, nunca vira responsibleId.
 */
import type { Tx } from "@/lib/workflow/runtime";
import type { CaseRole } from "./constants";
import { findRootInstance } from "./tree";

export interface AssignmentSnapshotEntry {
  id: number;
  role: CaseRole;
  userId: number | null;
  lawyerId: number | null;
  /** User com status ACTIVE (sempre false para Lawyer). */
  userActive: boolean;
}

export interface AssigneeResolution {
  responsibleId: number | null;
  via: "ROLE" | "TITULAR_FALLBACK" | "UNASSIGNED";
  external?: { lawyerId: number };
  reason?: "ROLE_EMPTY" | "ROLE_EXTERNAL" | "ROLE_INACTIVE";
}

/** Decisão pura sobre os vínculos ATIVOS do caso raiz. */
export function resolveAssigneeFromSnapshot(
  snapshot: readonly AssignmentSnapshotEntry[],
  role: CaseRole,
): AssigneeResolution {
  const holder = snapshot.find((entry) => entry.role === role);
  if (holder?.userId != null && holder.userActive) {
    return { responsibleId: holder.userId, via: "ROLE" };
  }
  const reason: AssigneeResolution["reason"] = !holder
    ? "ROLE_EMPTY"
    : holder.lawyerId != null
      ? "ROLE_EXTERNAL"
      : "ROLE_INACTIVE";
  const external =
    holder?.lawyerId != null ? { lawyerId: holder.lawyerId } : undefined;
  const titular = snapshot.find((entry) => entry.role === "TITULAR");
  if (titular?.userId != null && titular.userActive) {
    return {
      responsibleId: titular.userId,
      via: "TITULAR_FALLBACK",
      reason,
      ...(external && { external }),
    };
  }
  return {
    responsibleId: null,
    via: "UNASSIGNED",
    reason,
    ...(external && { external }),
  };
}

/** Vínculos ativos do caso raiz, com o status do User. */
export async function loadAssignmentSnapshot(
  tx: Tx,
  rootInstanceId: number,
): Promise<AssignmentSnapshotEntry[]> {
  const rows = await tx.caseAssignment.findMany({
    where: { workflowInstanceId: rootInstanceId, endedAt: null },
    select: {
      id: true,
      role: true,
      userId: true,
      lawyerId: true,
      user: { select: { status: true } },
    },
    orderBy: { id: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    role: row.role as CaseRole,
    userId: row.userId,
    lawyerId: row.lawyerId,
    userActive: row.user?.status === "ACTIVE",
  }));
}

/** Resolve o responsável de uma tarefa de QUALQUER instância da árvore
 * (subfluxo usa os vínculos do caso raiz). */
export async function resolveWorkflowAssignee(
  tx: Tx,
  args: { instance: { id: number }; assigneeRole: CaseRole },
): Promise<AssigneeResolution & { rootInstanceId: number }> {
  const root = await findRootInstance(tx, args.instance.id);
  const snapshot = await loadAssignmentSnapshot(tx, root.id);
  return {
    ...resolveAssigneeFromSnapshot(snapshot, args.assigneeRole),
    rootInstanceId: root.id,
  };
}
