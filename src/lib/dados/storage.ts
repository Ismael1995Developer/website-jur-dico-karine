/**
 * Armazenamento privado dos arquivos `.xlsx` enviados — FORA de `public/`
 * (o volume de uploads existente é público; estes arquivos têm CPF/CNPJ).
 * Requer um volume Docker próprio em produção (ver docker-compose.yml).
 */
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

const IMPORT_STORAGE_DIR = process.env.IMPORT_STORAGE_DIR || "var/imports";

function absoluteDir(): string {
  return path.isAbsolute(IMPORT_STORAGE_DIR)
    ? IMPORT_STORAGE_DIR
    : path.join(process.cwd(), IMPORT_STORAGE_DIR);
}

export function hashFile(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function saveImportFile(
  buffer: Buffer,
  originalName: string,
): Promise<{ storagePath: string; fileHash: string }> {
  const dir = absoluteDir();
  await fs.mkdir(dir, { recursive: true });
  const ext = path.extname(originalName) || ".xlsx";
  const fileName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, buffer);
  return { storagePath: fullPath, fileHash: hashFile(buffer) };
}

export async function readImportFile(storagePath: string): Promise<Buffer> {
  return fs.readFile(storagePath);
}

export async function deleteImportFile(
  storagePath: string | null | undefined,
): Promise<void> {
  if (!storagePath) return;
  await fs.rm(storagePath, { force: true }).catch(() => {});
}
