import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  deletePartnerLawyer,
  updatePartnerLawyer,
} from "@/lib/parceiros/repository";
import { updatePartnerLawyerSchema } from "@/lib/parceiros/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; partnerId: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const values = await params;
    const processId = parsePositiveId(values.id, "Processo");
    const partnerId = parsePositiveId(values.partnerId, "Advogado parceiro");
    const parsed = updatePartnerLawyerSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const partner = await updatePartnerLawyer(
      processId,
      partnerId,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ partner });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const values = await params;
    const processId = parsePositiveId(values.id, "Processo");
    const partnerId = parsePositiveId(values.partnerId, "Advogado parceiro");
    await deletePartnerLawyer(processId, partnerId, tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
