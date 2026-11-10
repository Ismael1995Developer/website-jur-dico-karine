import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  countPublicationsByStatus,
  listPublications,
} from "@/lib/publicacoes/repository";
import { listPublicationsQuerySchema } from "@/lib/publicacoes/validation";
import { isSijConfigured } from "@/lib/sij/config";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/painel/publicacoes/caixa — publicações importadas (SIJ) do banco,
 * com filtros, contagem por status e a última sincronização. */
export async function GET(req: NextRequest) {
  try {
    await requirePermission("processes", "VIEW");
    const parsed = listPublicationsQuerySchema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const [result, counts, lastRun] = await Promise.all([
      listPublications(parsed.data),
      countPublicationsByStatus(),
      prisma.integrationSyncRun.findFirst({
        where: { provider: "SIJ" },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          status: true,
          trigger: true,
          startedAt: true,
          finishedAt: true,
          created: true,
          errorMessage: true,
        },
      }),
    ]);
    return NextResponse.json({
      ...result,
      counts,
      lastRun,
      configured: isSijConfigured(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
