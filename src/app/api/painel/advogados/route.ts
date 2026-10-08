import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthOrAgentPermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lista usuários ativos para selects de responsável (processos/audiências).
 * Acessível a qualquer usuário autenticado (≠ /api/painel/usuarios, só admin).
 * Agente de IA precisa de Processos › Ver ou Audiências › Ver.
 */
export async function GET() {
  try {
    await requireAuthOrAgentPermission(
      ["processes", "VIEW"],
      ["hearings", "VIEW"],
    );
    const users = await prisma.user.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}
