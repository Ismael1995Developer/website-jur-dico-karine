import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { isOwnerInScope } from "@/lib/permissions/scope-filters";
import { handleApiError, parsePositiveId } from "@/lib/api";
import {
  getProcessDetail,
  protocolProcess,
} from "@/lib/processos/process-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Transição Pré-processo → Protocolado: informa o CNJ. Ver protocolProcess
 * para o que acontece junto (Ação movida, lembrete resolvido, audit log).
 * Processo de caso responde 409 (o protocolo é feito pelo caso). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
      "processes",
      "EDIT",
    );
    const id = parsePositiveId((await params).id, "Processo");

    const existing = await getProcessDetail(id, tenant.tenantId);
    if (!existing) {
      return NextResponse.json(
        { error: "Processo não encontrado." },
        { status: 404 },
      );
    }
    if (!isOwnerInScope(scope, existing.responsibleLawyerId, scopeCtx)) {
      return NextResponse.json(
        { error: "Você não tem permissão sobre este processo." },
        { status: 403 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const processNumber = String(body?.processNumber ?? "");
    const process = await protocolProcess(
      id,
      processNumber,
      user.id,
      tenant.tenantId,
    );
    return NextResponse.json({ process });
  } catch (error) {
    return handleApiError(error);
  }
}
