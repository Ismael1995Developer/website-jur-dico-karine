import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatAdmin } from "@/lib/whatsapp/access";
import { logoutSession } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const { tenantId } = await requireChatAdmin();
    return NextResponse.json(await logoutSession(tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}
