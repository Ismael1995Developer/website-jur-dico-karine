/**
 * Só é importado (dinamicamente) por `instrumentation.ts` quando
 * NEXT_RUNTIME === "nodejs" — arquivo separado de propósito (padrão
 * recomendado pelo Next.js) para que o bundler não tente resolver `fs`,
 * `path`, `crypto` (usados por `src/lib/dados/storage.ts`) num contexto
 * sem os módulos nativos do Node disponíveis.
 */
import {
  reconcileStuckBatches,
  cleanupOldImportFiles,
} from "@/lib/dados/repository";
import { STALE_BATCH_MINUTES, FILE_RETENTION_HOURS } from "@/lib/dados/limits";

async function run() {
  try {
    const stale = await reconcileStuckBatches(STALE_BATCH_MINUTES);
    if (stale > 0) {
      console.warn(
        `[instrumentation] ${stale} lote(s) de importação recuperados (travados por reinício).`,
      );
    }
  } catch (error) {
    console.error(
      "[instrumentation] falha ao recuperar lotes travados:",
      error,
    );
  }

  try {
    await cleanupOldImportFiles(FILE_RETENTION_HOURS);
  } catch (error) {
    console.error(
      "[instrumentation] falha ao limpar arquivos de importação antigos:",
      error,
    );
  }
}

void run();
