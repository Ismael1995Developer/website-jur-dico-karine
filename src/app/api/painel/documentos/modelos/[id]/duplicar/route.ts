import { NextRequest, NextResponse } from "next/server";
import { requireTenantPermission } from "@/lib/tenant/context";
import { handleApiError } from "@/lib/api";
import {
  getTemplate,
  duplicateTemplate,
} from "@/lib/documentos/template-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** POST /api/painel/documentos/modelos/[id]/duplicar — duplica um modelo. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { user, tenant } = await requireTenantPermission(
      "documents",
      "CREATE",
    );
    const { id } = await params;

    const original = await getTemplate(Number(id), tenant.tenantId);
    if (!original) {
      return NextResponse.json(
        { error: "Modelo não encontrado." },
        { status: 404 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const newName =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : `${original.name} (cópia)`;

    const template = await duplicateTemplate(
      Number(id),
      tenant.tenantId,
      newName,
      user.id,
    );
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
