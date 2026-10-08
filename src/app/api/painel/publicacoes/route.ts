import { NextRequest, NextResponse } from "next/server";
import { requireAuthOrAgentPermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { fetchPublicacoes } from "@/lib/djen/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes — intimações/publicações do DJEN (pela OAB).
 * Agente de IA precisa de Processos › Ver. */
export async function GET(req: NextRequest) {
  try {
    await requireAuthOrAgentPermission(["processes", "VIEW"]);
    const limit = Math.min(
      50,
      Math.max(5, Number(new URL(req.url).searchParams.get("limit")) || 15),
    );
    const publicacoes = await fetchPublicacoes(limit);
    const numbers = publicacoes
      .map((item) => item.processo.replace(/\D/g, ""))
      .filter(Boolean);
    const processes = numbers.length
      ? await prisma.process.findMany({
          where: { processNumber: { in: numbers } },
          select: { id: true, processNumber: true },
        })
      : [];
    const ids = new Map(
      processes.map((process) => [process.processNumber, process.id]),
    );
    for (const item of publicacoes) {
      item.processId = ids.get(item.processo.replace(/\D/g, "")) ?? null;
    }
    return NextResponse.json({ publicacoes });
  } catch (error) {
    return handleApiError(error);
  }
}
