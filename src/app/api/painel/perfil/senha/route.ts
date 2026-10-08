import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionAuth, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { changeOwnPassword } from "@/lib/users/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual"),
  newPassword: z.string().min(8, "A nova senha deve ter ao menos 8 caracteres"),
});

/**
 * POST /api/painel/perfil/senha — troca a própria senha (BUG-009).
 * Sempre exige a senha atual (mesmo a temporária). Ao concluir, revoga
 * sessões antigas e reemite o cookie do dispositivo atual — sem isso, a
 * revogação derrubaria também quem acabou de trocar a senha agora.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireSessionAuth();
    const body = await req.json();

    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    await changeOwnPassword(
      user.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
