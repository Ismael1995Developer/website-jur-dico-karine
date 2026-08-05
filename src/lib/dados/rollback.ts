/**
 * Reversão de um lote de importação — só linhas CRIADAS (nunca desfaz uma
 * atualização, que sobrescreveria dados que já existiam antes da linha ser
 * tocada) e só quando o registro criado não ganhou vínculos depois (mesma
 * checagem usada para bloquear a exclusão manual de Cliente/Processo).
 */
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { getAdapter } from "./adapters";
import type { EntityKind } from "./types";

export type RollbackRowStatus =
  | "REVERTED"
  | "SKIPPED_HAS_DEPENDENTS"
  | "SKIPPED_ERROR";

export interface RollbackRowResult {
  rowNumber: number;
  entityId: number | null;
  status: RollbackRowStatus;
  reason?: string;
}

export async function rollbackBatch(
  batchId: number,
  actorId: number,
): Promise<RollbackRowResult[]> {
  const batch = await prisma.dataImportBatch.findUniqueOrThrow({
    where: { id: batchId },
  });
  const adapter = getAdapter(batch.entityType as EntityKind);

  // Do fim para o começo: mitigação simples para o caso raro de uma linha
  // mais nova do MESMO lote referenciar uma mais velha.
  const rows = await prisma.dataImportRow.findMany({
    where: { batchId, status: "CREATED" },
    orderBy: { rowNumber: "desc" },
  });

  const results: RollbackRowResult[] = [];
  for (const row of rows) {
    if (!row.entityId) {
      results.push({
        rowNumber: row.rowNumber,
        entityId: null,
        status: "SKIPPED_ERROR",
      });
      continue;
    }
    try {
      const dependents = await adapter.countDependents(row.entityId);
      if (dependents > 0) {
        results.push({
          rowNumber: row.rowNumber,
          entityId: row.entityId,
          status: "SKIPPED_HAS_DEPENDENTS",
          reason: `O registro já tem ${dependents} vínculo(s) criado(s) depois da importação — não é seguro remover automaticamente.`,
        });
        continue;
      }
      await adapter.remove(row.entityId, actorId);
      await recordAudit({
        actorId,
        action: "IMPORT_ROLLBACK",
        entityType: adapter.kind,
        entityId: row.entityId,
        changes: { batchId, sourceRow: row.rowNumber },
      });
      results.push({
        rowNumber: row.rowNumber,
        entityId: row.entityId,
        status: "REVERTED",
      });
    } catch (error) {
      results.push({
        rowNumber: row.rowNumber,
        entityId: row.entityId,
        status: "SKIPPED_HAS_DEPENDENTS",
        reason:
          error instanceof Error
            ? error.message
            : "Não foi possível reverter esta linha.",
      });
    }
  }

  const revertedCount = results.filter((r) => r.status === "REVERTED").length;
  const allReverted = rows.length > 0 && revertedCount === rows.length;
  await prisma.dataImportBatch.update({
    where: { id: batchId },
    data: {
      status: allReverted ? "ROLLED_BACK" : batch.status,
      errorMessage:
        revertedCount > 0 && !allReverted
          ? "Reversão parcial — alguns registros não puderam ser revertidos com segurança (ver detalhes)."
          : batch.errorMessage,
    },
  });

  return results;
}
