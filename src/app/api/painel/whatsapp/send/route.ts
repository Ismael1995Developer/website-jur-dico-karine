import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireChatSend } from "@/lib/whatsapp/access";
import { sendText } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    jid: z.string(),
    text: z.string().trim().min(1).max(4000),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const { user, tenantId } = await requireChatSend();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Mensagem inválida." },
        { status: 400 },
      );
    }
    const message = await sendText(
      tenantId,
      parsed.data.jid,
      parsed.data.text,
      {
        userId: String(user.id),
        userName: user.name,
      },
    );
    return NextResponse.json({ message });
  } catch (error) {
    return handleApiError(error);
  }
}
