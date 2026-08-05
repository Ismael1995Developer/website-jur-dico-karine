import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  getProcessDetail,
  updateProcess,
  deleteProcess,
} from "@/lib/processos/process-repository";
import { updateProcessSchema } from "@/lib/processos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id] — ficha completa (com prazos e audiências). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const process = await getProcessDetail(Number(id));
    if (!process) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH /api/painel/processos/[id] — atualiza a ficha (inclui status/arquivar). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireAuth();
    const { id } = await params;
    const body = await req.json();

    const parsed = updateProcessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const process = await updateProcess(Number(id), parsed.data);
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/painel/processos/[id] — exclusão definitiva (restrita a admin). */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const user = await requireAdmin();
    const { id } = await params;
    await deleteProcess(Number(id), user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
