import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireChatSend } from "@/lib/whatsapp/access";
import { forwardMessage } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ mid: z.string(), toJid: z.string() }).strict();

export async function POST(req: NextRequest) {
  try {
    const { tenantId } = await requireChatSend();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Escolha a mensagem e o destino." },
        { status: 400 },
      );
    }
    const message = await forwardMessage(
      tenantId,
      parsed.data.mid,
      parsed.data.toJid,
    );
    return NextResponse.json({ message });
  } catch (error) {
    return handleApiError(error);
  }
}
