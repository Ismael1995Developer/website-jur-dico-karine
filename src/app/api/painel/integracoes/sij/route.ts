import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isSijConfigured } from "@/lib/sij/config";
import {
  PUBLICATION_CATEGORIES,
  PUBLICATION_CATEGORY_LABELS,
} from "@/lib/publicacoes/classify";
import {
  getAutomationSwitches,
  savePipelineRules,
  setAutomationSwitches,
} from "@/lib/publicacoes/rules";
import {
  automationSwitchesSchema,
  pipelineRulesSchema,
} from "@/lib/publicacoes/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — estado da integração (nunca o token), fluxos com etapas e regras,
 * interruptores e as últimas execuções. */
export async function GET() {
  try {
    await requireAdmin();
    const [pipelines, switches, runs] = await Promise.all([
      prisma.legalActionPipeline.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          id: true,
          key: true,
          name: true,
          area: true,
          stages: {
            where: { active: true },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            select: { id: true, key: true, name: true, isClosing: true },
          },
          rules: {
            where: { active: true },
            select: { category: true, targetStageId: true, mode: true },
          },
        },
      }),
      getAutomationSwitches(),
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
          applied: true,
          errorMessage: true,
          triggeredBy: { select: { name: true } },
        },
      }),
    ]);
    return NextResponse.json({
      configured: isSijConfigured(),
      categories: PUBLICATION_CATEGORIES.map((key) => ({
        key,
        label: PUBLICATION_CATEGORY_LABELS[key],
      })),
      pipelines,
      switches,
      runs,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT — substitui as regras de UM fluxo. */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = pipelineRulesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 },
      );
    }
    const rules = await savePipelineRules(
      parsed.data.pipelineId,
      parsed.data.rules,
      user.id,
    );
    return NextResponse.json({ rules });
  } catch (error) {
    return handleApiError(error);
  }
}

/** PATCH — interruptores: automação geral e pausa da sincronização. */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = automationSwitchesSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const switches = await setAutomationSwitches(parsed.data, user.id);
    return NextResponse.json({ switches });
  } catch (error) {
    return handleApiError(error);
  }
}
