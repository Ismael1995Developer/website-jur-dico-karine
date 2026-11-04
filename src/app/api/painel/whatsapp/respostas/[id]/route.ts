import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api";
import { requireChatSend } from "@/lib/whatsapp/access";
import { deleteQuickReply } from "@/lib/whatsapp/quick-replies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { tenantId } = await requireChatSend();
    const id = Number((await context.params).id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { error: "Resposta inválida." },
        { status: 400 },
      );
    }
    const removed = await deleteQuickReply(tenantId, id);
    if (!removed) {
      return NextResponse.json(
        { error: "Resposta não encontrada." },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
