/** Helpers compartilhados pelas rotas de `/api/painel/dados/*`. */
import { NextResponse } from "next/server";
import { ApiInputError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import {
  ENTITY_SLUGS,
  SLUG_TO_ENTITY,
  isEntitySlug,
  type EntityKind,
} from "./types";
import { ALLOWED_UPLOAD_MIME } from "./limits";

export { ENTITY_SLUGS };

export class DadosNotFoundError extends Error {
  status = 404;
}

export function resolveEntityFromSlug(slug: string): EntityKind {
  if (!isEntitySlug(slug)) {
    throw new ApiInputError(
      `Entidade inválida: "${slug}". Use ${Object.values(ENTITY_SLUGS).join(", ")}.`,
    );
  }
  return SLUG_TO_ENTITY[slug];
}

export function xlsxResponse(buffer: Buffer, fileName: string): NextResponse {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": ALLOWED_UPLOAD_MIME,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Carrega o lote e garante que pertence à entidade da rota (evita um /clientes/importar/7 ler um lote de Processos). */
export async function requireBatchForEntity(
  batchId: number,
  entityType: EntityKind,
) {
  const batch = await prisma.dataImportBatch.findUnique({
    where: { id: batchId },
  });
  if (!batch || batch.entityType !== entityType) {
    throw new DadosNotFoundError("Lote de importação não encontrado.");
  }
  return batch;
}

export function parseBatchId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0)
    throw new ApiInputError("ID de lote inválido");
  return id;
}
