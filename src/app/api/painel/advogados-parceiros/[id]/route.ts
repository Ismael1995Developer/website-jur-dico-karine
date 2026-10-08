import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import { updateLawyer } from "@/lib/parceiros/repository";
import { updateLawyerSchema } from "@/lib/parceiros/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/painel/advogados-parceiros/[id] — edita ou desativa o cadastro. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("partners", "EDIT");
    const id = parsePositiveId((await params).id, "Advogado parceiro");
    const parsed = updateLawyerSchema.safeParse(
      await req.json().catch(() => undefined),
    );
    if (!parsed.success) return invalidInputResponse(parsed.error);
    const lawyer = await updateLawyer(
      id,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ lawyer });
  } catch (error) {
    return handleApiError(error);
  }
}
