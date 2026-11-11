import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError, parsePositiveId } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { updateProcessValue } from "@/lib/processos/value-repository";
import { updateProcessValueSchema } from "@/lib/processos/value-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; valueId: string }> };

/** PATCH — confirmar (opcionalmente atualizando o valor da causa do
 * processo), descartar, reabrir ou editar um valor. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission("processes", "EDIT");
    const { id, valueId } = await params;
    const processId = parsePositiveId(id, "Processo");
    const valueIdNumber = parsePositiveId(valueId, "Valor");
    const found = await prisma.process.count({
      where: {
        id: processId,
        OR: [{ tenantId: tenant.tenantId }, { tenantId: null }],
      },
    });
    if (!found) {
      return NextResponse.json(
        { error: "Processo não encontrado" },
        { status: 404 },
      );
    }
    const parsed = updateProcessValueSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 },
      );
    }
    const value = await updateProcessValue(
      processId,
      valueIdNumber,
      parsed.data,
      user.id,
    );
    return NextResponse.json({ value });
  } catch (error) {
    return handleApiError(error);
  }
}
