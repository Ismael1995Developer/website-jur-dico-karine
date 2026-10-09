import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import {
  handleApiError,
  invalidInputResponse,
  parsePositiveId,
} from "@/lib/api";
import {
  deleteAgreement,
  getAgreement,
  updateAgreement,
} from "@/lib/acordos/repository";
import { updateAgreementSchema } from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "VIEW",
    );
    const agreement = await getAgreement(
      parsePositiveId((await params).id, "Acordo"),
      tenant.tenantId,
    );
    if (!agreement) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, agreement.responsibleId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }
    return NextResponse.json({ agreement });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Acordo");

    const existing = await getAgreement(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => undefined);
    const parsed = updateAgreementSchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, { input: body });
    // Parceiro é gravado no vínculo do processo: mesma permissão da aba
    // Parceiros do processo.
    if (parsed.data.partners?.length) {
      await requireTenantPermission("processes", "EDIT");
    }
    return NextResponse.json({
      agreement: await updateAgreement(
        id,
        tenant.tenantId,
        parsed.data,
        user.id,
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "DELETE",
    );
    const id = parsePositiveId((await params).id, "Acordo");

    const existing = await getAgreement(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Acordo não encontrado" },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este acordo." },
        { status: 403 },
      );
    }

    await deleteAgreement(id, tenant.tenantId, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
