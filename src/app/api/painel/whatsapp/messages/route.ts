import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatView } from "@/lib/whatsapp/access";
import { listMessages } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requireChatView();
    const jid = new URL(req.url).searchParams.get("jid") ?? "";
    return NextResponse.json({
      messages: await listMessages(tenantId, jid),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
