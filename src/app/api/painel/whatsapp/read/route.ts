import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireChatView } from "@/lib/whatsapp/access";
import { markRead } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ jid: z.string() }).strict();

export async function POST(req: NextRequest) {
  try {
    const { tenantId } = await requireChatView();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Conversa inválida." },
        { status: 400 },
      );
    }
    await markRead(tenantId, parsed.data.jid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
