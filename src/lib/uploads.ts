import path from "path";

/**
 * Regras comuns a quem grava (/api/painel/upload) e a quem serve
 * (/uploads/<arquivo>) as imagens enviadas pelo painel.
 */

const CONTENT_TYPE_BY_EXT = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
} as const;

export type ImageExt = Exclude<keyof typeof CONTENT_TYPE_BY_EXT, "jpeg">;

// Nome simples: começa com letra ou número e termina em extensão de imagem.
// Sem barras, "%", espaços, byte nulo ou arquivo oculto.
const SAFE_NAME = /^[a-z0-9][a-z0-9._-]{0,199}\.(?:png|jpe?g|webp|gif|avif)$/i;

/** Pasta das imagens (volume em produção), sempre absoluta. */
export function uploadDir(): string {
  return path.resolve(
    process.cwd(),
    process.env.BLOG_UPLOAD_DIR || "public/uploads",
  );
}

/** Caminho absoluto do arquivo dentro de `dir`, ou null se o nome não serve. */
export function resolveUploadPath(
  fileName: string,
  dir = uploadDir(),
): string | null {
  if (!SAFE_NAME.test(fileName) || fileName.includes("..")) return null;
  const filePath = path.resolve(dir, fileName);
  return path.dirname(filePath) === path.resolve(dir) ? filePath : null;
}

/** Formato real da imagem pela assinatura do conteúdo, ou null. */
export function detectImageExt(bytes: Buffer): ImageExt | null {
  const ascii = (start: number, end: number) =>
    bytes.toString("latin1", start, end);

  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (ascii(0, 3) === "\xff\xd8\xff") return "jpg";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (bytes.length >= 16 && ascii(4, 8) === "ftyp") {
    // Marca principal (byte 8) e compatíveis (do byte 16 ao fim da caixa).
    const end = Math.min(bytes.readUInt32BE(0), bytes.length, 256);
    for (let i = 8; i + 4 <= end; i += 4) {
      const brand = ascii(i, i + 4);
      if (i !== 12 && (brand === "avif" || brand === "avis")) return "avif";
    }
  }
  return null;
}

export function contentTypeFor(ext: ImageExt): string {
  return CONTENT_TYPE_BY_EXT[ext];
}
