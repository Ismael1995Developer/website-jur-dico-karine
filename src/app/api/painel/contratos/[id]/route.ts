import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { getContract, updateContract } from "@/lib/contracts/repository";
import { updateContractSchema } from "@/lib/contracts/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "contracts",
      "VIEW",
    );
    const contract = await getContract(
      parsePositiveId((await params).id, "Contrato"),
      tenant.tenantId,
    );
    if (!contract) {
      return NextResponse.json(
        { error: "Contrato não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, contract.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este contrato." },
        { status: 403 },
      );
    }
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Só edita os campos do próprio contrato — nunca re-executa a automação
 * (ver comentário em updateContract). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "contracts",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Contrato");

    const existing = await getContract(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Contrato não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este contrato." },
        { status: 403 },
      );
    }

    const parsed = updateContractSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const contract = await updateContract(
      id,
      tenant.tenantId,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ contract });
  } catch (error) {
    return handleApiError(error);
  }
}
