/**
 * Limites do motor de importação/exportação — ajustados para o container de
 * produção (512 MB RAM / 0.5 CPU, processo único `next start`). Ver
 * "Processamento, limites e infraestrutura" no plano da funcionalidade.
 */
import type { EntityKind } from "./types";

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROWS_PER_SHEET = 5000;
export const MAX_INSTALLMENTS_PER_AGREEMENT = 120; // mesmo limite de acordos/validation.ts

export const ALLOWED_UPLOAD_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const ALLOWED_UPLOAD_EXTENSION = ".xlsx";

/** Acima deste nº de linhas o lote roda em segundo plano (via `after()`). */
export const SYNC_ROW_LIMIT: Record<EntityKind, number> = {
  Client: 300,
  Process: 300,
  // Cada linha de Acordo pode gerar até 120 registros filhos (parcelas) —
  // corte bem mais conservador.
  Agreement: 50,
};

/** De quantas em quantas linhas o progresso é salvo e o event loop é cedido. */
export const PROGRESS_CHUNK_SIZE: Record<EntityKind, number> = {
  Client: 100,
  Process: 100,
  Agreement: 20,
};

/** Arquivo original enviado é apagado do disco depois disso (metadados ficam). */
export const FILE_RETENTION_HOURS = 24;

/** Lote sem progresso há mais que isso, ainda em PROCESSING/VALIDATING, é
 * considerado travado (reinício/crash do servidor) e marcado FAILED no boot. */
export const STALE_BATCH_MINUTES = 30;
