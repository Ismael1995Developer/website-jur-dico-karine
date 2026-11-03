import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatView } from "@/lib/whatsapp/access";
import { getStatus } from "@/lib/whatsapp/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estado da sessão do escritório logado. Ignora qualquer id vindo da URL. */
export async function GET() {
  try {
    const { tenantId } = await requireChatView();
    return NextResponse.json(await getStatus(tenantId));
  } catch (error) {
    return handleApiError(error);
  }
}
