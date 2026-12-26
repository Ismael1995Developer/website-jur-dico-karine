import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { requireStaff } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { detectImageExt, uploadDir } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Rodada RBAC AÇÃO+ESCOPO — upload de imagem genérico, usado antes de saber
 * o destino final (blog, e possivelmente outros módulos) — sem recurso de
 * catálogo próprio, então não dá pra checar `<recurso>:CREATE` aqui. Subiu
 * de `requireAuth()` (qualquer conta autenticada, inclusive sem NENHUM
 * cargo/permissão) para `requireStaff()` — a "permissão mínima coerente"
 * pedida pelo prompt: fecha acesso de fora da equipe interna, sem inventar
 * uma permissão de catálogo pra um recurso que não é bem uma entidade de
 * negócio. A autorização definitiva já é revalidada no destino: associar a
 * imagem a um Post exige `articles:CREATE/EDIT` (rotas de blog), por
 * exemplo — este endpoint só grava o arquivo, não associa a nada sozinho.
 */
export async function POST(req: NextRequest) {
  try {
    await requireStaff();

    const form = await req.formData();
    const file = form.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { error: "Nenhum arquivo enviado." },
        { status: 400 },
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Imagem muito grande (máximo 5 MB)." },
        { status: 400 },
      );
    }

    // Formato pelo conteúdo, não pelo tipo informado pelo navegador: a rota
    // que serve /uploads só entrega o que passa nesta mesma verificação.
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = detectImageExt(bytes);
    if (!ext) {
      return NextResponse.json(
        { error: "Formato inválido. Use JPG, PNG, WEBP, AVIF ou GIF." },
        { status: 400 },
      );
    }
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

    const absDir = uploadDir();
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(absDir, fileName), bytes);

    // URL pública servida por /api/uploads/[filename] (rewrite de /uploads)
    return NextResponse.json({ url: `/uploads/${fileName}` }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
