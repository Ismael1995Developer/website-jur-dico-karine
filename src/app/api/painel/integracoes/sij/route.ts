import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isSijConfigured } from "@/lib/sij/config";
import { TERMINAL_ACTION_STAGE_KEYS } from "@/lib/acoes/constants";
import {
  PUBLICATION_CATEGORIES,
  PUBLICATION_CATEGORY_LABELS,
} from "@/lib/publicacoes/classify";
import { getKanbanRules, saveKanbanRules } from "@/lib/publicacoes/rules";
import { kanbanRulesSchema } from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — estado da integração SIJ (nunca o token), regras e histórico. */
export async function GET() {
  try {
    await requireAdmin();
    const [rules, stageRows, runs] = await Promise.all([
      getKanbanRules(),
      prisma.legalActionStage.findMany({
        where: {
          active: true,
          key: { notIn: [...TERMINAL_ACTION_STAGE_KEYS] },
        },
        orderBy: [{ pipeline: { sortOrder: "asc" } }, { sortOrder: "asc" }],
        select: { key: true, name: true },
      }),
      prisma.integrationSyncRun.findMany({
        where: { provider: "SIJ" },
        orderBy: { startedAt: "desc" },
        take: 10,
        select: {
          id: true,
          trigger: true,
          status: true,
          startedAt: true,
          finishedAt: true,
          windowFrom: true,
          windowTo: true,
          fetched: true,
          created: true,
          updated: true,
          skipped: true,
          linked: true,
          suggested: true,
          errorMessage: true,
          triggeredBy: { select: { name: true } },
        },
      }),
    ]);
    // A regra aponta uma KEY; cada ação usa a etapa dessa key no SEU fluxo.
    // Mesma key em vários fluxos aparece uma vez (nomes juntos).
    const byKey = new Map<string, Set<string>>();
    for (const row of stageRows) {
      byKey.set(row.key, (byKey.get(row.key) ?? new Set()).add(row.name));
    }
    const stages = [...byKey.entries()].map(([key, names]) => ({
      key,
      name: [...names].join(" / "),
    }));
    return NextResponse.json({
      configured: isSijConfigured(),
      categories: PUBLICATION_CATEGORIES.map((key) => ({
        key,
        label: PUBLICATION_CATEGORY_LABELS[key],
      })),
      stages,
      rules,
      runs,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT — grava o mapa categoria → etapa (etapa ativa e não terminal). */
export async function PUT(req: NextRequest) {
  try {
    await requireAdmin();
    const parsed = kanbanRulesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const rules = await saveKanbanRules(parsed.data.rules);
    return NextResponse.json({ rules });
  } catch (error) {
    return handleApiError(error);
  }
}
