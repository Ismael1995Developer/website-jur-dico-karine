import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthOrAgentPermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lista enxuta de usuários ativos (id/nome/e-mail) — usada pelos seletores de
 * responsável/participantes da Agenda. Qualquer usuário autenticado pode ler
 * (diferente de `/api/painel/usuarios`, que é a listagem completa, ADMIN-only).
 * Agente de IA precisa de Agenda › Ver.
 */
export async function GET() {
  try {
    await requireAuthOrAgentPermission(["agenda", "VIEW"]);
    const users = await prisma.user.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, avatar: true },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
