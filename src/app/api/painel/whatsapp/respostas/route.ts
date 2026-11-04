import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api";
import { requireChatSend, requireChatView } from "@/lib/whatsapp/access";
import {
  createQuickReply,
  listQuickReplies,
  parseQuickReply,
} from "@/lib/whatsapp/quick-replies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ title: z.string(), text: z.string() }).strict();

export async function GET() {
  try {
    const { tenantId } = await requireChatView();
    return NextResponse.json({ replies: await listQuickReplies(tenantId) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId } = await requireChatSend();
    const parsed = schema.safeParse(await req.json());
    const reply = parsed.success ? parseQuickReply(parsed.data) : null;
    if (!reply) {
      return NextResponse.json(
        { error: "Informe um título e o texto da resposta." },
        { status: 400 },
      );
    }
    return NextResponse.json(await createQuickReply(tenantId, reply), {
      status: 201,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
