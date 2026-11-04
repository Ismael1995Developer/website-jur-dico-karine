import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatSend, requireChatView } from "@/lib/whatsapp/access";
import { downloadMedia, sendMedia } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 16 * 1024 * 1024;

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requireChatView();
    const mid = new URL(req.url).searchParams.get("mid") ?? "";
    const media = await downloadMedia(tenantId, mid);
    const headers = new Headers({
      "Content-Type": media.mimetype,
      "Cache-Control": "private, max-age=3600",
    });
    if (media.fileName) {
      headers.set(
        "Content-Disposition",
        `inline; filename*=UTF-8''${encodeURIComponent(media.fileName)}`,
      );
    }
    return new NextResponse(media.buffer, { headers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId } = await requireChatSend();
    const form = await req.formData();
    const file = form.get("file");
    const jid = String(form.get("jid") ?? "");
    const caption = String(form.get("caption") ?? "");
    const viewOnce = form.get("viewOnce") === "1";
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Escolha um arquivo de até 16 MB." },
        { status: 400 },
      );
    }
    const message = await sendMedia(
      tenantId,
      jid,
      {
        buffer: Buffer.from(await file.arrayBuffer()),
        mimetype: file.type || "application/octet-stream",
        fileName: file.name,
      },
      { caption: caption.trim() || undefined, viewOnce },
    );
    return NextResponse.json({ message });
  } catch (error) {
    return handleApiError(error);
  }
}
