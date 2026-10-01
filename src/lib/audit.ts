import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type AuditClient = PrismaClient | Prisma.TransactionClient;

export interface AuditInput {
  actorId?: number | null;
  /** Snapshot do tenant da ação (AuditLog.tenantId). Opcional: quem não
   * informa continua gravando nulo, como antes. */
  tenantId?: string | null;
  action: string;
  entityType: string;
  entityId: string | number;
  changes?: Prisma.InputJsonValue;
}

/** Registra alterações críticas sem guardar segredos ou snapshots completos. */
export async function recordAudit(
  input: AuditInput,
  client: AuditClient = prisma,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      tenantId: input.tenantId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: String(input.entityId),
      changes: input.changes,
    },
  });
}
