import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import {
  applyPipelineDistribution,
  listDistributionBatches,
  planPipelineDistribution,
} from "@/lib/acoes/pipeline-distribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const applySchema = z.object({
  actionIds: z.array(z.number().int().positive()).min(1).max(5000),
});

/** GET — prévia (nada é gravado) + lotes recentes (para desfazer). */
export async function GET() {
  try {
    await requireAdmin();
    const [plan, batches] = await Promise.all([
      planPipelineDistribution(),
      listDistributionBatches(),
    ]);
    return NextResponse.json({ plan, batches });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST — aplica às ações confirmadas na prévia. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = applySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Seleção inválida" }, { status: 400 });
    }
    const result = await applyPipelineDistribution(
      parsed.data.actionIds,
      user.id,
    );
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
