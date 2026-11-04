import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatSend } from "@/lib/whatsapp/access";
import { sendVoice } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const { tenantId } = await requireChatSend();
    const form = await req.formData();
    const audio = form.get("audio");
    const jid = String(form.get("jid") ?? "");
    if (
      !(audio instanceof File) ||
      audio.size === 0 ||
      audio.size > MAX_BYTES
    ) {
      return NextResponse.json(
        { error: "Grave um áudio de até 8 MB." },
        { status: 400 },
      );
    }
    const message = await sendVoice(
      tenantId,
      jid,
      Buffer.from(await audio.arrayBuffer()),
    );
    return NextResponse.json({ message });
  } catch (error) {
    return handleApiError(error);
  }
}
