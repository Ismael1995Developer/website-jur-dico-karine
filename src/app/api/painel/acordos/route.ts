import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { agreementScopeWhere } from "@/lib/permissions/scope-filters";
import { handleApiError, invalidInputResponse } from "@/lib/api";
import { createAgreement, listAgreements } from "@/lib/acordos/repository";
import {
  agreementFiltersSchema,
  createAgreementSchema,
} from "@/lib/acordos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { tenant, scope, scopeCtx } = await requireTenantPermission(
      "agreements",
      "VIEW",
    );
    const raw = Object.fromEntries(new URL(req.url).searchParams.entries());
    const parsed = agreementFiltersSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Filtros inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    return NextResponse.json(
      await listAgreements(
        parsed.data,
        tenant.tenantId,
        agreementScopeWhere(scope, scopeCtx),
      ),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "agreements",
      "CREATE",
    );
    const body = await req.json().catch(() => undefined);
    const parsed = createAgreementSchema.safeParse(body);
    if (!parsed.success)
      return invalidInputResponse(parsed.error, undefined, { input: body });
    // Parceiro é gravado no vínculo do processo: mesma permissão da aba
    // Parceiros do processo.
    if (parsed.data.partners?.length) {
      await requireTenantPermission("processes", "EDIT");
    }
    const agreement = await createAgreement(
      parsed.data,
      tenant.tenantId,
      user.id,
    );
    return NextResponse.json({ agreement }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
