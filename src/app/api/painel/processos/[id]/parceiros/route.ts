import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  createPartnerLawyer,
  financialSummary,
  listPartnerLawyers,
} from "@/lib/parceiros/repository";
import { createPartnerLawyerSchema } from "@/lib/parceiros/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/painel/processos/[id]/parceiros — parceiros vinculados + resumo
 * (honorários brutos / participação dos parceiros / honorários líquidos). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant } = await requireTenantPermission("processes", "VIEW");
    const processId = parsePositiveId((await params).id, "Processo");
    const [partners, summary] = await Promise.all([
      listPartnerLawyers(processId, tenant.tenantId),
      financialSummary(processId, tenant.tenantId),
    ]);
    return NextResponse.json({ partners, summary });
  } catch (error) {
    return handleApiError(error);
  }
}

/** POST /api/painel/processos/[id]/parceiros — vincula um advogado parceiro. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const processId = parsePositiveId((await params).id, "Processo");
    const parsed = createPartnerLawyerSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const partner = await createPartnerLawyer(
      processId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ partner }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
