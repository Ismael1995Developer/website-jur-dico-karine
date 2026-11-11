import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { undoPipelineDistribution } from "@/lib/acoes/pipeline-distribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ batchId: z.string().uuid() });

/** POST — desfaz um lote (só as ações não movidas desde então). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireAdmin();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Lote inválido" }, { status: 400 });
    }
    const result = await undoPipelineDistribution(parsed.data.batchId, user.id);
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
