import { promises as fs } from "fs";
import path from "path";
import {
  contentTypeFor,
  detectImageExt,
  resolveUploadPath,
  uploadDir,
} from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function notFound() {
  // Sem cache: o arquivo pode passar a existir logo depois.
  return new Response("Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Serve as imagens enviadas pelo painel. O servidor standalone do Next só
 * enxerga os arquivos de `public/` que existiam na inicialização; por isso
 * /uploads/<arquivo> é reescrito para cá (next.config.ts) e lido do disco a
 * cada requisição.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  const filePath = resolveUploadPath(filename);
  if (!filePath) return notFound();

  let bytes: Buffer<ArrayBuffer>;
  try {
    // realpath: um link simbólico não pode levar para fora da pasta.
    const [realDir, realFile] = await Promise.all([
      fs.realpath(uploadDir()),
      fs.realpath(filePath),
    ]);
    if (path.dirname(realFile) !== realDir) return notFound();
    bytes = await fs.readFile(realFile);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EISDIR") return notFound();
    throw error;
  }

  // O tipo vem do conteúdo: arquivo que não é imagem não é servido.
  const ext = detectImageExt(bytes);
  if (!ext) return notFound();

  return new Response(bytes, {
    headers: {
      "Content-Type": contentTypeFor(ext),
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
