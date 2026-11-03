import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatView } from "@/lib/whatsapp/access";
import { listChats } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { tenantId } = await requireChatView();
    return NextResponse.json({ chats: await listChats(tenantId) });
  } catch (error) {
    return handleApiError(error);
  }
}
