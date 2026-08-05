import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { getAdapter } from "@/lib/dados/adapters";
import {
  findSheet,
  loadWorkbookFromBuffer,
  autoMapHeaders,
  parseSheet,
} from "@/lib/dados/workbook";
import {
  createImportBatch,
  findRecentImportByHash,
  setBatchStatus,
} from "@/lib/dados/repository";
import { saveImportFile, hashFile } from "@/lib/dados/storage";
import { resolveEntityFromSlug } from "@/lib/dados/route-helpers";
import {
  ALLOWED_UPLOAD_EXTENSION,
  ALLOWED_UPLOAD_MIME,
  MAX_FILE_BYTES,
  MAX_ROWS_PER_SHEET,
} from "@/lib/dados/limits";
import {
  DEFAULT_EMPTY_CELL_POLICY,
  DEFAULT_IMPORT_MODE,
} from "@/lib/dados/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entidade: string }> };

/** POST /api/painel/dados/[entidade]/importar/upload — Etapa 2 do assistente. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await requireImportAccess();
    const entityType = resolveEntityFromSlug((await params).entidade);
    const adapter = getAdapter(entityType);

    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "Nenhum arquivo enviado." },
        { status: 400 },
      );
    }
    if (!file.name.toLowerCase().endsWith(ALLOWED_UPLOAD_EXTENSION)) {
      return NextResponse.json(
        { error: "Formato inválido. Envie um arquivo .xlsx (Excel)." },
        { status: 400 },
      );
    }
    if (file.type && file.type !== ALLOWED_UPLOAD_MIME) {
      return NextResponse.json(
        {
          error:
            "Tipo de arquivo inválido. Envie um arquivo .xlsx gerado pelo Excel.",
        },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error: `Arquivo muito grande (máximo ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB).`,
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let workbook;
    try {
      workbook = await loadWorkbookFromBuffer(buffer);
    } catch {
      return NextResponse.json(
        {
          error:
            "Não foi possível abrir o arquivo. Ele pode estar corrompido, protegido por senha ou não ser um .xlsx válido.",
        },
        { status: 400 },
      );
    }

    const sheet = findSheet(workbook, adapter.sheetName);
    if (!sheet) {
      return NextResponse.json(
        {
          error: `A planilha "${adapter.sheetName}" não foi encontrada no arquivo. Use o modelo oficial (baixe em "Baixar modelo Excel") e não renomeie as abas.`,
        },
        { status: 400 },
      );
    }

    const parsed = parseSheet(sheet);
    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "A planilha não tem nenhuma linha de dados." },
        { status: 400 },
      );
    }
    if (parsed.rows.length > MAX_ROWS_PER_SHEET) {
      return NextResponse.json(
        {
          error: `A planilha tem ${parsed.rows.length} linhas — o máximo permitido é ${MAX_ROWS_PER_SHEET}.`,
        },
        { status: 400 },
      );
    }

    const fileHash = hashFile(buffer);
    const recentSameHash = await findRecentImportByHash(entityType, fileHash);

    const { storagePath } = await saveImportFile(buffer, file.name);
    const suggestedMapping = autoMapHeaders(parsed.headers, adapter.columns);

    const batch = await createImportBatch({
      entityType,
      mode: DEFAULT_IMPORT_MODE,
      emptyCellPolicy: DEFAULT_EMPTY_CELL_POLICY,
      fileName: file.name,
      fileHash,
      storagePath,
      userId: user.id,
    });
    // Persistido já aqui para a rota de mapeamento decidir síncrono x
    // segundo plano sem precisar reabrir o arquivo.
    await setBatchStatus(batch.id, "PENDING", {
      totalRows: parsed.rows.length,
    });

    return NextResponse.json({
      batchId: batch.id,
      headers: parsed.headers,
      suggestedMapping,
      totalRowsDetected: parsed.rows.length,
      columns: adapter.columns,
      duplicateWarning: recentSameHash
        ? {
            previousBatchId: recentSameHash.id,
            importedAt: recentSameHash.createdAt,
            createdRows: recentSameHash.createdRows,
            updatedRows: recentSameHash.updatedRows,
          }
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
