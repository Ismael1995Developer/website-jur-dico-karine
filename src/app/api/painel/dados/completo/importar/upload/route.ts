import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireImportAccess } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { ALL_ADAPTERS } from "@/lib/dados/adapters";
import {
  autoMapHeaders,
  findSheet,
  loadWorkbookFromBuffer,
  parseSheet,
} from "@/lib/dados/workbook";
import { createImportBatch, setBatchStatus } from "@/lib/dados/repository";
import { saveImportFile, hashFile } from "@/lib/dados/storage";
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

/**
 * POST /api/painel/dados/completo/importar/upload — um arquivo com as 3
 * planilhas (Clientes, Processos, Acordos). Cria 3 `DataImportBatch`
 * ligados por `groupId`, processados depois nessa ordem fixa.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireImportAccess();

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
        { error: "Tipo de arquivo inválido." },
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
            "Não foi possível abrir o arquivo. Ele pode estar corrompido ou protegido por senha.",
        },
        { status: 400 },
      );
    }

    const missing = ALL_ADAPTERS.filter(
      (a) => !findSheet(workbook, a.sheetName),
    );
    if (missing.length > 0) {
      return NextResponse.json(
        {
          error: `Planilha(s) não encontrada(s): ${missing.map((a) => a.sheetName).join(", ")}. Use o "modelo completo".`,
        },
        { status: 400 },
      );
    }

    const fileHash = hashFile(buffer);
    const { storagePath } = await saveImportFile(buffer, file.name);
    const groupId = randomUUID();

    const results = [];
    for (const adapter of ALL_ADAPTERS) {
      const sheet = findSheet(workbook, adapter.sheetName)!;
      const parsed = parseSheet(sheet);
      if (parsed.rows.length > MAX_ROWS_PER_SHEET) {
        return NextResponse.json(
          {
            error: `A planilha "${adapter.sheetName}" tem ${parsed.rows.length} linhas — o máximo permitido é ${MAX_ROWS_PER_SHEET}.`,
          },
          { status: 400 },
        );
      }
      const suggestedMapping = autoMapHeaders(parsed.headers, adapter.columns);
      const batch = await createImportBatch({
        entityType: adapter.kind,
        mode: DEFAULT_IMPORT_MODE,
        emptyCellPolicy: DEFAULT_EMPTY_CELL_POLICY,
        fileName: file.name,
        fileHash,
        storagePath,
        userId: user.id,
        groupId,
      });
      await setBatchStatus(batch.id, "PENDING", {
        totalRows: parsed.rows.length,
      });
      results.push({
        batchId: batch.id,
        entityType: adapter.kind,
        headers: parsed.headers,
        suggestedMapping,
        totalRowsDetected: parsed.rows.length,
        columns: adapter.columns,
      });
    }

    return NextResponse.json({ groupId, batches: results });
  } catch (error) {
    return handleApiError(error);
  }
}
