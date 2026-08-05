/**
 * "Importação completa": um arquivo com as planilhas Clientes, Processos e
 * Acordos, processadas nessa ordem fixa — cada uma comitada por inteiro
 * antes da próxima começar. É isso que permite um Processo referenciar (por
 * código externo ou CPF/CNPJ, nunca por ID) um Cliente criado na MESMA
 * planilha: quando a fase de Processos roda, os Clientes já existem de
 * verdade no banco.
 */
import { prisma } from "@/lib/prisma";
import { runExecution, runValidation } from "./batch-runner";
import { ENTITY_KINDS, type EntityKind } from "./types";

const PHASE_ORDER: EntityKind[] = ["Client", "Process", "Agreement"];

export async function getGroupBatches(groupId: string) {
  const batches = await prisma.dataImportBatch.findMany({ where: { groupId } });
  return PHASE_ORDER.map((kind) => batches.find((b) => b.entityType === kind)).filter(
    (b): b is NonNullable<typeof b> => Boolean(b),
  );
}

/**
 * Roda a validação das 3 planilhas em sequência, passando adiante as
 * identidades (código externo/CPF-CNPJ/número) de cada planilha já
 * processada — assim a validação de Processos sabe reconhecer um Cliente
 * "que vai existir" antes de qualquer gravação real acontecer.
 */
export async function runGroupValidation(groupId: string): Promise<void> {
  const batches = await getGroupBatches(groupId);
  const pending = new Set<string>();

  for (const batch of batches) {
    await runValidation(batch.id, new Set(pending));
    const rows = await prisma.dataImportRow.findMany({
      where: { batchId: batch.id },
      select: { rawData: true },
    });
    for (const row of rows) {
      const raw = row.rawData as Record<string, unknown>;
      for (const value of Object.values(raw)) {
        if (value == null || value === "") continue;
        const text = String(value).trim();
        if (text) pending.add(text.toLowerCase());
        const digits = text.replace(/\D/g, "");
        if (digits) pending.add(digits);
      }
    }
  }
}

export async function runGroupExecution(
  groupId: string,
  actorId: number,
  blockOnAnyError: boolean,
): Promise<void> {
  const batches = await getGroupBatches(groupId);

  if (blockOnAnyError && batches.some((b) => b.errorRows > 0)) {
    await prisma.dataImportBatch.updateMany({
      where: { groupId },
      data: {
        status: "CANCELED",
        errorMessage:
          "Importação completa bloqueada: existem linhas com erro em uma ou mais planilhas " +
          "(política \"bloquear tudo se houver erro\" selecionada).",
        finishedAt: new Date(),
      },
    });
    return;
  }

  for (const batch of batches) {
    await runExecution(batch.id, actorId);
  }
}

export function isCompleteGroupEntity(kind: string): kind is EntityKind {
  return (ENTITY_KINDS as readonly string[]).includes(kind);
}
